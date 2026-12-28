const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const {
  computeUnitPricing,
  computeShippingCost,
  computeFreeShippingRemaining,
  getShippingPolicy,
  normalizePaymentMethod,
  roundCurrency,
} = require('../utils/pricing');
const {
  assertCloudinaryAssetExists,
  deleteCustomizationCloudinaryAssets,
} = require('./uploadService');
const {
  lockCloudinaryAssetReferences,
} = require('./cloudinaryAssetReferences');

const CART_INCLUDE = {
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          price: true,
          discountPrice: true,
          stock: true,
          isActive: true,
          category: { select: { id: true, name: true, slug: true, isActive: true } },
          images: {
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            take: 1,
            select: { id: true, imageUrl: true, altText: true, isPrimary: true },
          },
        },
      },
      variant: {
        select: {
          id: true,
          productId: true,
          name: true,
          value: true,
          additionalPrice: true,
          stock: true,
        },
      },
      customization: {
        select: {
          id: true,
          imageUrl: true,
          publicId: true,
          frameSize: true,
          orientation: true,
          customText: true,
          instructions: true,
        },
      },
    },
  },
};

function sanitizeCustomizationInput(raw = {}) {
  return {
    imageUrl: raw.imageUrl ? String(raw.imageUrl).trim() : null,
    publicId: raw.publicId ? String(raw.publicId).trim() : null,
    frameSize: String(raw.frameSize).trim(),
    orientation: raw.orientation ? String(raw.orientation).toUpperCase() : 'PORTRAIT',
    customText: raw.customText ? String(raw.customText).trim() : null,
    instructions: raw.instructions ? String(raw.instructions).trim() : null,
  };
}

function formatCartResponse(cart, { paymentMethod = 'COD' } = {}) {
  const rawItems = cart?.items || [];

  // Track aggregated cart quantities per product & variant to spot shared over-allocation
  const totalProductQty = new Map();
  const totalVariantQty = new Map();
  for (const item of rawItems) {
    totalProductQty.set(item.productId, (totalProductQty.get(item.productId) || 0) + item.quantity);
    if (item.variantId) {
      totalVariantQty.set(item.variantId, (totalVariantQty.get(item.variantId) || 0) + item.quantity);
    }
  }

  let subtotal = 0;
  let itemCount = 0;
  let hasStockIssues = false;

  const items = rawItems.map((item) => {
    const product = item.product;
    const variant = item.variant;
    const pricing = computeUnitPricing(product, variant);
    const lineSubtotal = roundCurrency(pricing.unitPrice * item.quantity);

    const availableStock = variant
      ? Math.min(Number(product?.stock || 0), Number(variant.stock || 0))
      : Number(product?.stock || 0);

    const otherProductQty = (totalProductQty.get(item.productId) || 0) - item.quantity;
    const productCapacityForLine = Math.max(0, Number(product?.stock || 0) - otherProductQty);
    const otherVariantQty = item.variantId
      ? (totalVariantQty.get(item.variantId) || 0) - item.quantity
      : 0;
    const variantCapacityForLine = variant
      ? Math.max(0, Number(variant.stock || 0) - otherVariantQty)
      : productCapacityForLine;
    const maxLineQuantity =
      product &&
      product.isActive &&
      product.category?.isActive !== false &&
      (!item.variantId || (variant && variant.productId === product.id))
        ? Math.min(productCapacityForLine, variantCapacityForLine)
        : 0;

    let isAvailable = true;
    let stockIssue = null;
    if (!product || !product.isActive) {
      isAvailable = false;
      stockIssue = 'This product is currently unavailable.';
    } else if (product.category?.isActive === false) {
      isAvailable = false;
      stockIssue = 'This product category is currently unavailable.';
    } else if (item.variantId && (!variant || variant.productId !== product.id)) {
      isAvailable = false;
      stockIssue = 'Selected variant is no longer available.';
    } else if (availableStock <= 0) {
      isAvailable = false;
      stockIssue = 'Out of stock.';
    } else if (totalProductQty.get(item.productId) > Number(product.stock || 0)) {
      isAvailable = false;
      stockIssue = `Combined quantity exceeds available product stock (${product.stock}).`;
    } else if (item.variantId && totalVariantQty.get(item.variantId) > Number(variant.stock || 0)) {
      isAvailable = false;
      stockIssue = `Combined quantity exceeds variant stock (${variant.stock}).`;
    }

    if (!isAvailable) hasStockIssues = true;
    subtotal = roundCurrency(subtotal + lineSubtotal);
    itemCount += item.quantity;

    const primaryImage = product?.images?.[0] || null;

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      customizationId: item.customizationId,
      quantity: item.quantity,
      unitPrice: pricing.unitPrice,
      basePrice: pricing.basePrice,
      regularPrice: pricing.regularPrice,
      variantAddon: pricing.variantAddon,
      lineSubtotal,
      availableStock,
      maxLineQuantity,
      isAvailable,
      stockIssue,
      product: product
        ? {
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            stock: product.stock,
            isActive: product.isActive,
            category: product.category,
            primaryImageUrl: primaryImage?.imageUrl || null,
            primaryImageAlt: primaryImage?.altText || product.name,
          }
        : null,
      variant: variant
        ? {
            id: variant.id,
            name: variant.name,
            value: variant.value,
            additionalPrice: Number(variant.additionalPrice || 0),
            stock: variant.stock,
          }
        : null,
      customization: item.customization || null,
    };
  });

  const activePaymentMethod = normalizePaymentMethod(paymentMethod);
  const codShippingCost = computeShippingCost(subtotal, 'COD');
  const codFreeShippingRemaining = computeFreeShippingRemaining(subtotal, 'COD');
  const prepaidShippingCost = computeShippingCost(subtotal, 'ONLINE');
  const prepaidFreeShippingRemaining = computeFreeShippingRemaining(subtotal, 'ONLINE');

  const shippingCost =
    activePaymentMethod === 'ONLINE' ? prepaidShippingCost : codShippingCost;
  const freeShippingRemaining =
    activePaymentMethod === 'ONLINE' ? prepaidFreeShippingRemaining : codFreeShippingRemaining;
  const estimatedTotal = roundCurrency(subtotal + shippingCost);

  return {
    id: cart?.id || null,
    items,
    itemCount,
    subtotal,
    shippingCost,
    freeShippingRemaining,
    estimatedTotal,
    shippingByMethod: {
      COD: {
        shippingCost: codShippingCost,
        freeShippingRemaining: codFreeShippingRemaining,
        estimatedTotal: roundCurrency(subtotal + codShippingCost),
      },
      ONLINE: {
        shippingCost: prepaidShippingCost,
        freeShippingRemaining: prepaidFreeShippingRemaining,
        estimatedTotal: roundCurrency(subtotal + prepaidShippingCost),
      },
    },
    shippingPolicy: getShippingPolicy(),
    hasStockIssues,
  };
}

async function getOrCreateCart(tx, userId) {
  let cart = await tx.cart.findUnique({ where: { userId }, include: CART_INCLUDE });
  if (!cart) {
    cart = await tx.cart.create({ data: { userId }, include: CART_INCLUDE });
  }
  return cart;
}

async function getOrCreateCartSummary(tx, userId) {
  let cart = await tx.cart.findUnique({
    where: { userId },
    select: {
      id: true,
      items: {
        select: {
          id: true,
          productId: true,
          variantId: true,
          customizationId: true,
          quantity: true,
        },
      },
    },
  });
  if (!cart) {
    cart = await tx.cart.create({
      data: { userId },
      select: { id: true },
    });
    cart.items = [];
  }
  return cart;
}

async function getCart(userId, options = {}) {
  const db = options?.db || prisma;
  const cart = await getOrCreateCart(db, userId);
  return formatCartResponse(cart, options);
}

async function addCartItem(userId, data, options = {}) {
  const db = options?.db || prisma;
  const verifyCloudinaryAsset = options?.assertAssetExists || assertCloudinaryAssetExists;
  const quantity = Number(data.quantity ?? 1);
  const requestedVariantId = data.variantId ? String(data.variantId).trim() : null;
  const hasCustomization = Boolean(data.customization);
  const customFields = hasCustomization ? sanitizeCustomizationInput(data.customization) : null;

  const product = await db.product.findUnique({
    where: { id: String(data.productId).trim() },
    include: {
      variants: true,
      category: { select: { id: true, name: true, isActive: true } },
    },
  });
  if (!product || !product.isActive || product.category?.isActive === false) {
    throw new ApiError(404, 'Product is unavailable or does not exist.');
  }

  let selectedVariant = null;
  if (product.variants.length > 0) {
    if (!requestedVariantId) {
      throw new ApiError(400, 'Please select a variant option before adding to cart.');
    }
    selectedVariant = product.variants.find((v) => v.id === requestedVariantId) || null;
    if (!selectedVariant) {
      throw new ApiError(400, 'Selected product variant does not exist.');
    }
  } else if (requestedVariantId) {
    throw new ApiError(400, 'This product does not use variants.');
  }

  await db.$transaction(async (tx) => {
      await getOrCreateCartSummary(tx, userId);
      await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;
      await lockCloudinaryAssetReferences(tx, customFields?.publicId ? [customFields.publicId] : []);
      if (customFields?.publicId) await verifyCloudinaryAsset(customFields.publicId);
      const cart = await getOrCreateCartSummary(tx, userId);

      const existingProductQty = cart.items
        .filter((item) => item.productId === product.id)
        .reduce((sum, item) => sum + item.quantity, 0);

      if (existingProductQty + quantity > product.stock) {
        const remaining = Math.max(0, product.stock - existingProductQty);
        throw new ApiError(
          409,
          remaining > 0
            ? `Only ${remaining} more unit(s) of "${product.name}" available in stock.`
            : `"${product.name}" is out of available stock in your cart.`
        );
      }

      if (selectedVariant) {
        const existingVariantQty = cart.items
          .filter((item) => item.variantId === selectedVariant.id)
          .reduce((sum, item) => sum + item.quantity, 0);

        if (existingVariantQty + quantity > selectedVariant.stock) {
          const remainingVar = Math.max(0, selectedVariant.stock - existingVariantQty);
          throw new ApiError(
            409,
            remainingVar > 0
              ? `Only ${remainingVar} more unit(s) available for ${selectedVariant.name}: ${selectedVariant.value}.`
              : `${selectedVariant.name}: ${selectedVariant.value} has reached its available stock limit in your cart.`
          );
        }
      }

      if (!hasCustomization) {
        const existingLine = cart.items.find(
          (item) =>
            item.productId === product.id &&
            item.variantId === (selectedVariant ? selectedVariant.id : null) &&
            !item.customizationId
        );

        if (existingLine) {
          await tx.cartItem.update({
            where: { id: existingLine.id },
            data: { quantity: existingLine.quantity + quantity },
          });
          return;
        }

        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            productId: product.id,
            variantId: selectedVariant ? selectedVariant.id : null,
            quantity,
          },
        });
        return;
      }

      const createdCustomization = await tx.customization.create({
        data: {
          productId: product.id,
          userId,
          ...customFields,
        },
      });

      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          variantId: selectedVariant ? selectedVariant.id : null,
          customizationId: createdCustomization.id,
          quantity,
        },
      });
    },
    { maxWait: 10000, timeout: 25000 }
  );

  return getCart(userId, { db });
}

async function updateCartItem(userId, itemId, data, options = {}) {
  const db = options?.db || prisma;
  const existingItem = await db.cartItem.findFirst({
    where: { id: itemId, cart: { userId } },
    include: {
      cart: { include: { items: true } },
      product: {
        include: {
          category: { select: { id: true, name: true, isActive: true } },
        },
      },
      variant: true,
      customization: true,
    },
  });

  if (!existingItem) {
    throw new ApiError(404, 'Cart item not found.');
  }

  if (
    !existingItem.product ||
    !existingItem.product.isActive ||
    existingItem.product.category?.isActive === false
  ) {
    throw new ApiError(400, 'This product is no longer available.');
  }

  const nextQuantity =
    data.quantity !== undefined ? Number(data.quantity) : existingItem.quantity;

  const otherProductQty = existingItem.cart.items
    .filter((i) => i.id !== itemId && i.productId === existingItem.productId)
    .reduce((sum, i) => sum + i.quantity, 0);

  if (otherProductQty + nextQuantity > existingItem.product.stock) {
    const maxForItem = Math.max(0, existingItem.product.stock - otherProductQty);
    throw new ApiError(
      409,
      `Only ${maxForItem} unit(s) available for "${existingItem.product.name}".`
    );
  }

  if (existingItem.variantId && existingItem.variant) {
    const otherVariantQty = existingItem.cart.items
      .filter((i) => i.id !== itemId && i.variantId === existingItem.variantId)
      .reduce((sum, i) => sum + i.quantity, 0);

    if (otherVariantQty + nextQuantity > existingItem.variant.stock) {
      const maxForVariant = Math.max(0, existingItem.variant.stock - otherVariantQty);
      throw new ApiError(
        409,
        `Only ${maxForVariant} unit(s) available for ${existingItem.variant.name}: ${existingItem.variant.value}.`
      );
    }
  }

  await db.$transaction(async (tx) => {
    if (data.quantity !== undefined) {
      await tx.cartItem.update({
        where: { id: itemId },
        data: { quantity: nextQuantity },
      });
    }

    if (data.customization && existingItem.customizationId) {
      const c = data.customization;
      const updatePayload = {};
      if (c.frameSize !== undefined) updatePayload.frameSize = String(c.frameSize).trim();
      if (c.orientation !== undefined) {
        updatePayload.orientation = String(c.orientation).toUpperCase();
      }
      if (c.customText !== undefined) {
        updatePayload.customText = c.customText ? String(c.customText).trim() : null;
      }
      if (c.instructions !== undefined) {
        updatePayload.instructions = c.instructions ? String(c.instructions).trim() : null;
      }
      if (Object.keys(updatePayload).length > 0) {
        await tx.customization.update({
          where: { id: existingItem.customizationId },
          data: updatePayload,
        });
      }
    }
  });

  return getCart(userId, { db });
}

/**
 * Filters publicIds down to those no longer referenced by any Customization
 * or OrderItem record, preventing unsafe deletion of shared or ordered media.
 */
async function collectOrphanedCustomizationAssets(db, publicIds = []) {
  const candidateIds = Array.from(
    new Set(
      (publicIds || [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean)
    )
  );
  if (candidateIds.length === 0) return [];

  const orphaned = [];
  for (const publicId of candidateIds) {
    const [remainingCustCount, orderedCount] = await Promise.all([
      db.customization.count({ where: { publicId } }),
      db.orderItem.count({ where: { customization: { publicId } } }),
    ]);
    if (remainingCustCount === 0 && orderedCount === 0) {
      orphaned.push(publicId);
    }
  }
  return orphaned;
}

async function removeCartItem(userId, itemId) {
  const customizationPublicId = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;
    const existingItem = await tx.cartItem.findFirst({
      where: { id: itemId, cart: { userId } },
      include: { customization: { select: { id: true, publicId: true } } },
    });
    if (!existingItem) throw new ApiError(404, 'Cart item not found.');

    const publicId = existingItem.customization?.publicId || null;
    await lockCloudinaryAssetReferences(tx, publicId ? [publicId] : []);
    await tx.cartItem.delete({ where: { id: itemId } });

    if (existingItem.customizationId) {
      await tx.customization.deleteMany({
        where: { id: existingItem.customizationId, orderItems: { none: {} } },
      });
    }
    return publicId;
  });

  const cloudinaryCleanup = customizationPublicId
    ? await deleteCustomizationCloudinaryAssets([customizationPublicId])
    : { requested: 0, deleted: 0, failed: 0, preserved: 0 };
  return { cart: await getCart(userId), cloudinaryCleanup };
}

async function clearCart(userId) {
  const publicIds = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: { include: { customization: { select: { id: true, publicId: true } } } } },
    });
    if (!cart || cart.items.length === 0) return [];

    const ids = cart.items.map((item) => item.customization?.publicId).filter(Boolean);
    await lockCloudinaryAssetReferences(tx, ids);
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

    const candidateCustomizationIds = cart.items
      .filter((item) => item.customizationId && item.customization)
      .map((item) => item.customizationId);
    if (candidateCustomizationIds.length > 0) {
      const referenced = await tx.orderItem.findMany({
        where: { customizationId: { in: candidateCustomizationIds } },
        select: { customizationId: true },
      });
      const referencedSet = new Set(referenced.map((item) => item.customizationId));
      const deletableIds = candidateCustomizationIds.filter((id) => !referencedSet.has(id));
      if (deletableIds.length > 0) {
        await tx.customization.deleteMany({ where: { id: { in: deletableIds } } });
      }
    }
    return ids;
  });

  const cloudinaryCleanup = await deleteCustomizationCloudinaryAssets(publicIds);
  return { cart: await getCart(userId), cloudinaryCleanup };
}

module.exports = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  collectOrphanedCustomizationAssets,
  formatCartResponse,
};
