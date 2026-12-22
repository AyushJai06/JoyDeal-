const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { LOW_STOCK_THRESHOLD } = require('../validators/inventoryValidator');

const INVENTORY_PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  images: {
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    take: 1,
    select: { id: true, imageUrl: true, altText: true, isPrimary: true },
  },
  variants: {
    orderBy: [{ name: 'asc' }, { value: 'asc' }],
    select: {
      id: true,
      productId: true,
      name: true,
      value: true,
      additionalPrice: true,
      stock: true,
    },
  },
};

function getStockStatus(stock) {
  const num = Number(stock || 0);
  if (num <= 0) return 'OUT_OF_STOCK';
  if (num <= LOW_STOCK_THRESHOLD) return 'LOW_STOCK';
  return 'IN_STOCK';
}

function formatInventoryProduct(product) {
  const variants = (product.variants || []).map((variant) => ({
    ...variant,
    additionalPrice: Number(variant.additionalPrice || 0),
    stockStatus: getStockStatus(variant.stock),
  }));

  const totalVariantStock = variants.reduce((sum, v) => sum + Number(v.stock || 0), 0);
  const lowStockVariantCount = variants.filter((v) => v.stockStatus === 'LOW_STOCK').length;
  const outOfStockVariantCount = variants.filter((v) => v.stockStatus === 'OUT_OF_STOCK').length;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    price: Number(product.price),
    discountPrice: product.discountPrice !== null ? Number(product.discountPrice) : null,
    stock: Number(product.stock || 0),
    stockStatus: getStockStatus(product.stock),
    isActive: product.isActive,
    category: product.category || null,
    primaryImageUrl: product.images?.[0]?.imageUrl || null,
    primaryImageAlt: product.images?.[0]?.altText || product.name,
    variants,
    variantCount: variants.length,
    totalVariantStock,
    lowStockVariantCount,
    outOfStockVariantCount,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

let neonHistoryTableConfirmed = false;

/**
 * Safely checks whether the InventoryMovement table exists in PostgreSQL
 * without aborting the enclosing transaction if the migration is pending.
 */
async function isInventoryHistoryTableReady(db = prisma) {
  if (typeof db?.$queryRaw !== 'function') {
    return Boolean(db?.inventoryMovement && typeof db.inventoryMovement.create === 'function');
  }
  if (neonHistoryTableConfirmed) return true;

  try {
    const rows = await db.$queryRaw`
      SELECT to_regclass('public."InventoryMovement"') IS NOT NULL AS "exists"
    `;
    const exists = Boolean(rows?.[0]?.exists);
    if (exists) {
      neonHistoryTableConfirmed = true;
    }
    return exists;
  } catch {
    return false;
  }
}

function buildInventoryMovementData(payload) {
  return {
    productId: payload.productId || null,
    variantId: payload.variantId || null,
    orderId: payload.orderId || null,
    performedById: payload.performedById || null,
    productName: String(payload.productName),
    sku: String(payload.sku),
    variantLabel: payload.variantLabel ? String(payload.variantLabel) : null,
    performedByName: payload.performedByName ? String(payload.performedByName) : null,
    performedByEmail: payload.performedByEmail ? String(payload.performedByEmail) : null,
    movementType: payload.movementType,
    previousStock: Number(payload.previousStock),
    newStock: Number(payload.newStock),
    quantityDelta: Number(payload.quantityDelta),
    reason: String(payload.reason).trim(),
  };
}

/**
 * Records an immutable InventoryMovement entry inside an active transaction when
 * the InventoryMovement table is available.
 */
async function recordInventoryMovement(tx, payload) {
  const ready = await isInventoryHistoryTableReady(tx);
  if (!ready || !tx?.inventoryMovement) {
    return { recorded: false, movement: null };
  }

  const movement = await tx.inventoryMovement.create({
    data: buildInventoryMovementData(payload),
  });

  return { recorded: true, movement };
}

/**
 * Records multiple InventoryMovement rows in a single batch query when supported,
 * falling back to individual creates when running against mock transaction clients.
 */
async function recordInventoryMovementsBatch(tx, payloads = []) {
  if (!Array.isArray(payloads) || payloads.length === 0) {
    return { recorded: true, count: 0 };
  }
  const ready = await isInventoryHistoryTableReady(tx);
  if (!ready || !tx?.inventoryMovement) {
    return { recorded: false, count: 0 };
  }

  const rows = payloads.map(buildInventoryMovementData);
  if (rows.length > 1 && typeof tx.inventoryMovement.createMany === 'function') {
    const result = await tx.inventoryMovement.createMany({ data: rows });
    return { recorded: true, count: Number(result?.count ?? rows.length) };
  }

  for (const data of rows) {
    await tx.inventoryMovement.create({ data });
  }
  return { recorded: true, count: rows.length };
}

function computeAdjustedStock(previousStock, adjustmentType, quantity) {
  if (adjustmentType === 'INCREASE') return previousStock + quantity;
  if (adjustmentType === 'DECREASE') return previousStock - quantity;
  if (adjustmentType === 'SET') return quantity;
  throw new ApiError(400, `Unsupported adjustmentType "${adjustmentType}".`);
}

function parseDateBoundary(value, endOfDay = false) {
  const raw = String(value).trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const parsed = isDateOnly
    ? new Date(`${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    : new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function getInventorySummary(historyTableReady) {
  const [
    totalProducts,
    stockSum,
    lowStockProducts,
    outOfStockProducts,
    totalVariants,
    variantStockSum,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.product.aggregate({ _sum: { stock: true } }),
    prisma.product.count({ where: { stock: { gt: 0, lte: LOW_STOCK_THRESHOLD } } }),
    prisma.product.count({ where: { stock: { lte: 0 } } }),
    prisma.productVariant.count(),
    prisma.productVariant.aggregate({ _sum: { stock: true } }),
  ]);

  return {
    totalProducts,
    totalAvailableStock: Number(stockSum._sum?.stock || 0),
    lowStockProducts,
    outOfStockProducts,
    inStockProducts: Math.max(0, totalProducts - lowStockProducts - outOfStockProducts),
    totalVariants,
    totalVariantStock: Number(variantStockSum._sum?.stock || 0),
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    historyTableReady,
  };
}

async function listAdminInventory(query = {}) {
  const {
    search,
    categoryId,
    stockStatus,
    sort = 'updated_desc',
    page = 1,
    limit = 15,
  } = query;

  const pageNum = Math.max(1, Number(page) || 1);
  const take = Math.min(50, Math.max(1, Number(limit) || 15));
  const skip = (pageNum - 1) * take;

  const where = {};

  if (categoryId && String(categoryId).trim()) {
    where.category = {
      OR: [{ id: String(categoryId).trim() }, { slug: String(categoryId).trim() }],
    };
  }

  if (stockStatus && String(stockStatus).trim()) {
    const normalizedStatus = String(stockStatus).trim().toUpperCase();
    if (normalizedStatus === 'OUT_OF_STOCK') {
      where.stock = { lte: 0 };
    } else if (normalizedStatus === 'LOW_STOCK') {
      where.stock = { gt: 0, lte: LOW_STOCK_THRESHOLD };
    } else if (normalizedStatus === 'IN_STOCK') {
      where.stock = { gt: LOW_STOCK_THRESHOLD };
    }
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { sku: { contains: q, mode: 'insensitive' } },
    ];
  }

  let orderBy = { updatedAt: 'desc' };
  if (sort === 'stock_asc') orderBy = { stock: 'asc' };
  if (sort === 'stock_desc') orderBy = { stock: 'desc' };
  if (sort === 'name_asc') orderBy = { name: 'asc' };
  if (sort === 'created_desc') orderBy = { createdAt: 'desc' };

  const historyTableReady = await isInventoryHistoryTableReady(prisma);
  const [products, total, summary] = await Promise.all([
    prisma.product.findMany({
      where,
      include: INVENTORY_PRODUCT_INCLUDE,
      orderBy,
      skip,
      take,
    }),
    prisma.product.count({ where }),
    getInventorySummary(historyTableReady),
  ]);

  return {
    items: products.map(formatInventoryProduct),
    summary,
    pagination: {
      page: pageNum,
      limit: take,
      total,
      totalPages: Math.ceil(total / take) || 1,
    },
  };
}

async function getAdminInventoryItem(productId) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: INVENTORY_PRODUCT_INCLUDE,
  });
  if (!product) {
    throw new ApiError(404, 'Product inventory record not found.');
  }

  const historyTableReady = await isInventoryHistoryTableReady(prisma);
  let movements = [];
  if (historyTableReady && prisma.inventoryMovement) {
    movements = await prisma.inventoryMovement.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        order: { select: { id: true, orderNumber: true } },
      },
    });
  }

  return {
    product: formatInventoryProduct(product),
    movements,
    historyTableReady,
    lowStockThreshold: LOW_STOCK_THRESHOLD,
  };
}

async function adjustInventoryStock(productId, data, adminUser = null) {
  const adjustmentType = String(data.adjustmentType || '').trim().toUpperCase();
  const quantity = Number(data.quantity);
  const variantId =
    data.variantId !== undefined && data.variantId !== null && String(data.variantId).trim()
      ? String(data.variantId).trim()
      : null;
  const reason = String(data.reason || '').trim();

  return prisma.$transaction(async (tx) => {
    let targetMovement = null;

    if (variantId) {
      await tx.$queryRaw`
        SELECT id FROM "ProductVariant"
        WHERE "id" = ${variantId} AND "productId" = ${productId}
        FOR UPDATE
      `;

      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        include: {
          product: { select: { id: true, name: true, sku: true, stock: true } },
        },
      });
      if (!variant) {
        throw new ApiError(404, 'Selected product variant was not found.');
      }

      const previousStock = Number(variant.stock || 0);
      const newStock = computeAdjustedStock(previousStock, adjustmentType, quantity);
      if (newStock < 0) {
        throw new ApiError(
          400,
          `Cannot reduce variant stock below 0 (current stock: ${previousStock}, requested decrease: ${quantity}).`
        );
      }

      await tx.productVariant.update({
        where: { id: variant.id },
        data: { stock: newStock },
      });

      await tx.product.update({
        where: { id: variant.productId },
        data: { updatedAt: new Date() },
      });

      targetMovement = await recordInventoryMovement(tx, {
        productId: variant.product.id,
        variantId: variant.id,
        performedById: adminUser?.id || null,
        productName: variant.product.name,
        sku: variant.product.sku,
        variantLabel: `${variant.name}: ${variant.value}`,
        performedByName: adminUser?.name || null,
        performedByEmail: adminUser?.email || null,
        movementType: adjustmentType,
        previousStock,
        newStock,
        quantityDelta: newStock - previousStock,
        reason,
      });
    } else {
      await tx.$queryRaw`
        SELECT id FROM "Product"
        WHERE "id" = ${productId}
        FOR UPDATE
      `;

      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { id: true, name: true, sku: true, stock: true },
      });
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      const previousStock = Number(product.stock || 0);
      const newStock = computeAdjustedStock(previousStock, adjustmentType, quantity);
      if (newStock < 0) {
        throw new ApiError(
          400,
          `Cannot reduce product stock below 0 (current stock: ${previousStock}, requested decrease: ${quantity}).`
        );
      }

      await tx.product.update({
        where: { id: product.id },
        data: { stock: newStock },
      });

      targetMovement = await recordInventoryMovement(tx, {
        productId: product.id,
        variantId: null,
        performedById: adminUser?.id || null,
        productName: product.name,
        sku: product.sku,
        variantLabel: null,
        performedByName: adminUser?.name || null,
        performedByEmail: adminUser?.email || null,
        movementType: adjustmentType,
        previousStock,
        newStock,
        quantityDelta: newStock - previousStock,
        reason,
      });
    }

    const refreshed = await tx.product.findUnique({
      where: { id: productId },
      include: INVENTORY_PRODUCT_INCLUDE,
    });

    return {
      product: formatInventoryProduct(refreshed),
      movement: targetMovement?.movement || null,
      historyRecorded: Boolean(targetMovement?.recorded),
    };
  });
}

async function listInventoryHistory(query = {}) {
  const {
    search,
    movementType,
    productId,
    startDate,
    endDate,
    page = 1,
    limit = 20,
  } = query;

  const pageNum = Math.max(1, Number(page) || 1);
  const take = Math.min(50, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * take;

  const historyTableReady = await isInventoryHistoryTableReady(prisma);
  if (!historyTableReady || !prisma.inventoryMovement) {
    return {
      items: [],
      historyTableReady: false,
      pagination: {
        page: pageNum,
        limit: take,
        total: 0,
        totalPages: 1,
      },
    };
  }

  const where = {};

  if (productId && String(productId).trim()) {
    where.productId = String(productId).trim();
  }

  if (movementType && String(movementType).trim()) {
    where.movementType = String(movementType).trim().toUpperCase();
  }

  if ((startDate && String(startDate).trim()) || (endDate && String(endDate).trim())) {
    const createdAt = {};
    if (startDate && String(startDate).trim()) {
      createdAt.gte = parseDateBoundary(startDate, false);
    }
    if (endDate && String(endDate).trim()) {
      createdAt.lte = parseDateBoundary(endDate, true);
    }
    where.createdAt = createdAt;
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    where.OR = [
      { productName: { contains: q, mode: 'insensitive' } },
      { sku: { contains: q, mode: 'insensitive' } },
      { variantLabel: { contains: q, mode: 'insensitive' } },
      { reason: { contains: q, mode: 'insensitive' } },
      { performedByName: { contains: q, mode: 'insensitive' } },
      { performedByEmail: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        order: { select: { id: true, orderNumber: true } },
      },
    }),
    prisma.inventoryMovement.count({ where }),
  ]);

  return {
    items,
    historyTableReady: true,
    pagination: {
      page: pageNum,
      limit: take,
      total,
      totalPages: Math.ceil(total / take) || 1,
    },
  };
}

module.exports = {
  LOW_STOCK_THRESHOLD,
  getStockStatus,
  isInventoryHistoryTableReady,
  recordInventoryMovement,
  recordInventoryMovementsBatch,
  computeAdjustedStock,
  listAdminInventory,
  getAdminInventoryItem,
  adjustInventoryStock,
  listInventoryHistory,
};
