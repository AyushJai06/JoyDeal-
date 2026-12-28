const crypto = require('crypto');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { computeUnitPricing, computeShippingCost, roundCurrency } = require('../utils/pricing');
const {
  isInventoryHistoryTableReady,
  recordInventoryMovementsBatch,
} = require('./inventoryService');

const CHECKOUT_TX_OPTIONS = {
  maxWait: 15000,
  timeout: 45000,
};

const ORDER_INCLUDE = {
  items: {
    orderBy: { id: 'asc' },
  },
  payments: {
    orderBy: { createdAt: 'desc' },
  },
};

const ADMIN_ORDER_LIST_SELECT = {
  id: true,
  orderNumber: true,
  totalAmount: true,
  orderStatus: true,
  paymentStatus: true,
  paymentMethod: true,
  shippingAddress: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  items: {
    select: {
      quantity: true,
    },
  },
};

const ADMIN_ORDER_SELECT = {
  id: true,
  userId: true,
  addressId: true,
  orderNumber: true,
  subtotal: true,
  shippingCost: true,
  discount: true,
  totalAmount: true,
  orderStatus: true,
  paymentStatus: true,
  paymentMethod: true,
  shippingAddress: true,
  notes: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
  },
  items: {
    orderBy: { id: 'asc' },
  },
  payments: {
    orderBy: { createdAt: 'desc' },
  },
};

const ALLOWED_ORDER_TRANSITIONS = {
  PENDING: ['CONFIRMED', 'PROCESSING', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

const BLOCKED_FULFILLMENT_PAYMENT_STATUSES = ['FAILED', 'REFUNDED'];

function getOrderTransitionBlockReason(order, nextStatus) {
  if (!order) return 'Order not found.';
  const currentStatus = order.orderStatus;
  const paymentStatus = order.paymentStatus;
  const method = String(order.paymentMethod || 'COD').toUpperCase();

  if (currentStatus === nextStatus) {
    return `Order is already marked as ${nextStatus}.`;
  }

  const baseAllowed = ALLOWED_ORDER_TRANSITIONS[currentStatus] || [];
  if (!baseAllowed.includes(nextStatus)) {
    return `Cannot transition order status from ${currentStatus} to ${nextStatus}.`;
  }

  // Cancellation / failed-delivery RTO is always allowed from pre-delivery states
  if (nextStatus === 'CANCELLED') {
    return null;
  }

  if (BLOCKED_FULFILLMENT_PAYMENT_STATUSES.includes(paymentStatus)) {
    if (nextStatus === 'DELIVERED') {
      return `Cannot mark an order as DELIVERED when payment status is ${paymentStatus}. Cancel the order (RTO) or resolve payment first.`;
    }
    return `Cannot move order to ${nextStatus} while payment status is ${paymentStatus}. Resolve payment or cancel the order (RTO).`;
  }

  if (nextStatus === 'DELIVERED' && method === 'COD' && paymentStatus !== 'PAID') {
    return 'Cash on Delivery (COD) payment must be collected and marked PAID before marking the order DELIVERED.';
  }

  return null;
}

function getAllowedOrderTransitions(order) {
  const baseAllowed = ALLOWED_ORDER_TRANSITIONS[order?.orderStatus] || [];
  return baseAllowed.filter((nextStatus) => !getOrderTransitionBlockReason(order, nextStatus));
}

function getPaymentTransitionBlockReason(order, nextPaymentStatus) {
  if (!order) return 'Order not found.';
  const currentPayment = order.paymentStatus;
  const orderStatus = order.orderStatus;
  const method = String(order.paymentMethod || 'COD').toUpperCase();

  if (currentPayment === nextPaymentStatus) {
    return `Payment status is already ${nextPaymentStatus}.`;
  }

  if (currentPayment === 'REFUNDED') {
    return 'Payment status (REFUNDED) has no further transitions.';
  }

  if (currentPayment === 'PAID') {
    if (nextPaymentStatus === 'REFUNDED') return null;
    return `Cannot transition payment status from PAID to ${nextPaymentStatus}.`;
  }

  if (method !== 'COD' && nextPaymentStatus === 'PAID') {
    return 'Online payments are currently disabled and cannot be manually marked as paid.';
  }

  if (method !== 'COD') {
    return `Manual payment status updates are disabled for ${method} orders until payment gateway integration.`;
  }

  if (orderStatus === 'CANCELLED') {
    return 'Cannot mark an unpaid cancelled order as paid or failed.';
  }

  if (orderStatus === 'DELIVERED') {
    if (nextPaymentStatus === 'FAILED') {
      return 'Cannot change payment status to FAILED for a DELIVERED order. Refunds must use REFUNDED.';
    }
    if (currentPayment === 'PENDING' && nextPaymentStatus === 'PAID') return null;
    if (currentPayment === 'FAILED' && nextPaymentStatus === 'PENDING') return null;
    return `Cannot transition payment status from ${currentPayment} to ${nextPaymentStatus} on a DELIVERED order.`;
  }

  if (currentPayment === 'PENDING' && (nextPaymentStatus === 'PAID' || nextPaymentStatus === 'FAILED')) {
    return null;
  }
  if (currentPayment === 'FAILED' && nextPaymentStatus === 'PENDING') {
    return null;
  }

  return `Cannot transition payment status from ${currentPayment} to ${nextPaymentStatus}.`;
}

function getAllowedPaymentTransitions(order) {
  const candidates = ['PAID', 'FAILED', 'PENDING', 'REFUNDED'];
  return candidates.filter((nextStatus) => !getPaymentTransitionBlockReason(order, nextStatus));
}

function formatAdminOrder(order, { includeDetails = true } = {}) {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const { user, items: rawItems, ...rest } = order;
  return {
    ...rest,
    ...(includeDetails ? { items: rawItems } : {}),
    customer: user || null,
    itemCount,
    lineItemCount: items.length,
    allowedOrderTransitions: getAllowedOrderTransitions(order),
    allowedPaymentTransitions: getAllowedPaymentTransitions(order),
  };
}

/**
 * Restores Product and ProductVariant inventory inside an active transaction
 * once for an order being transitioned to CANCELLED.
 */
async function restoreOrderInventory(tx, items = [], meta = {}) {
  const restoreByProduct = new Map();
  const restoreByVariant = new Map();
  const productFallbackMeta = new Map();
  const variantFallbackMeta = new Map();

  for (const item of items) {
    if (item.productId) {
      restoreByProduct.set(
        item.productId,
        (restoreByProduct.get(item.productId) || 0) + item.quantity
      );
      if (!productFallbackMeta.has(item.productId)) {
        productFallbackMeta.set(item.productId, {
          name: item.productName || 'Product',
          sku: item.sku || 'UNKNOWN',
        });
      }
    }
    if (item.variantId) {
      restoreByVariant.set(
        item.variantId,
        (restoreByVariant.get(item.variantId) || 0) + item.quantity
      );
      if (!variantFallbackMeta.has(item.variantId)) {
        variantFallbackMeta.set(item.variantId, {
          productId: item.productId || null,
          productName: item.productName || 'Product Variant',
          sku: item.sku || 'UNKNOWN',
          variantLabel:
            item.variantName && item.variantValue
              ? `${item.variantName}: ${item.variantValue}`
              : null,
        });
      }
    }
  }

  const canReturnProducts = typeof tx.product?.updateManyAndReturn === 'function';
  const canReturnVariants = typeof tx.productVariant?.updateManyAndReturn === 'function';
  const updatedProductSnapshots = new Map();
  const updatedVariantSnapshots = new Map();

  for (const [productId, qty] of restoreByProduct.entries()) {
    if (canReturnProducts) {
      const rows = await tx.product.updateManyAndReturn({
        where: { id: productId },
        data: { stock: { increment: qty } },
        select: { id: true, name: true, sku: true, stock: true },
      });
      if (rows[0]) {
        updatedProductSnapshots.set(productId, rows[0]);
      }
    } else {
      await tx.product.updateMany({
        where: { id: productId },
        data: { stock: { increment: qty } },
      });
    }
  }

  for (const [variantId, qty] of restoreByVariant.entries()) {
    if (canReturnVariants) {
      const rows = await tx.productVariant.updateManyAndReturn({
        where: { id: variantId },
        data: { stock: { increment: qty } },
        select: { id: true, productId: true, name: true, value: true, stock: true },
      });
      if (rows[0]) {
        updatedVariantSnapshots.set(variantId, rows[0]);
      }
    } else {
      await tx.productVariant.updateMany({
        where: { id: variantId },
        data: { stock: { increment: qty } },
      });
    }
  }

  if (await isInventoryHistoryTableReady(tx)) {
    const reason =
      meta.reason || `Order cancelled (${meta.orderNumber || meta.orderId || 'Order'})`;
    const movementPayloads = [];

    for (const [productId, qty] of restoreByProduct.entries()) {
      const prod =
        updatedProductSnapshots.get(productId) ||
        (await tx.product.findUnique({
          where: { id: productId },
          select: { id: true, name: true, sku: true, stock: true },
        }));
      if (prod) {
        const newStock = Number(prod.stock);
        movementPayloads.push({
          productId: prod.id,
          variantId: null,
          orderId: meta.orderId || null,
          performedById: meta.performedById || null,
          productName: prod.name,
          sku: prod.sku,
          variantLabel: null,
          performedByName: meta.performedByName || null,
          performedByEmail: meta.performedByEmail || null,
          movementType: 'ORDER_RESTORE',
          previousStock: newStock - qty,
          newStock,
          quantityDelta: qty,
          reason,
        });
      }
    }

    for (const [variantId, qty] of restoreByVariant.entries()) {
      const returnedVariant = updatedVariantSnapshots.get(variantId);
      const variant =
        returnedVariant ||
        (await tx.productVariant.findUnique({
          where: { id: variantId },
          select: {
            id: true,
            productId: true,
            name: true,
            value: true,
            stock: true,
            product: { select: { name: true, sku: true } },
          },
        }));
      if (variant) {
        const newStock = Number(variant.stock);
        const parentProd =
          updatedProductSnapshots.get(variant.productId) ||
          variant.product ||
          productFallbackMeta.get(variant.productId) ||
          variantFallbackMeta.get(variantId);
        movementPayloads.push({
          productId: variant.productId,
          variantId: variant.id,
          orderId: meta.orderId || null,
          performedById: meta.performedById || null,
          productName: parentProd?.name || 'Product Variant',
          sku: parentProd?.sku || 'UNKNOWN',
          variantLabel: `${variant.name}: ${variant.value}`,
          performedByName: meta.performedByName || null,
          performedByEmail: meta.performedByEmail || null,
          movementType: 'ORDER_RESTORE',
          previousStock: newStock - qty,
          newStock,
          quantityDelta: qty,
          reason,
        });
      }
    }

    await recordInventoryMovementsBatch(tx, movementPayloads);
  }
}

function generateOrderNumber() {
  const now = new Date();
  const datePart = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`;
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `JD-${datePart}-${randomPart}`;
}

function toAddressSnapshot(address) {
  return {
    fullName: address.fullName,
    phone: address.phone,
    addressLine: address.addressLine,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
}

function buildCustomizationSnapshot(customization) {
  if (!customization) return null;
  return {
    id: customization.id,
    imageUrl: customization.imageUrl || null,
    publicId: customization.publicId || null,
    frameSize: customization.frameSize,
    orientation: customization.orientation,
    customText: customization.customText || null,
    instructions: customization.instructions || null,
  };
}

function normalizeIdempotencyKey(data = {}, options = {}) {
  const raw = options?.headerKey ?? data?.idempotencyKey;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

/**
 * Places an order atomically inside a Prisma transaction:
 * enforces per-customer idempotency via (userId, idempotencyKey),
 * locks the customer's Cart row, validates address ownership & stock,
 * decrements product and variant inventory once per distinct SKU/variant,
 * stores immutable order/item/customization snapshots, creates the COD Payment row,
 * and clears CartItems while preserving Customization records.
 */
async function createOrderFromCart(userId, data, options = {}) {
  const paymentMethod = String(data.paymentMethod || 'COD').trim().toUpperCase();
  if (paymentMethod !== 'COD') {
    throw new ApiError(
      400,
      'Online payment is currently disabled until gateway integration. Please select Cash on Delivery.'
    );
  }

  const db = options?.db || prisma;
  const idempotencyKey = normalizeIdempotencyKey(data, options);

  // Warm schema-readiness cache outside the locked transaction (no-op once confirmed)
  await isInventoryHistoryTableReady(db);
  const resolvedActor = options?.actor || null;

  try {
    return await db.$transaction(async (tx) => {
      // 1. Serialize concurrent checkouts for the same user by locking their Cart row
      await tx.$queryRaw`SELECT id FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;

      // 2. Re-check idempotency key inside the Cart-locked transaction to catch simultaneous races
      if (idempotencyKey) {
        const existingOrder = await tx.order.findUnique({
          where: {
            userId_idempotencyKey: { userId, idempotencyKey },
          },
          include: ORDER_INCLUDE,
        });
        if (existingOrder) {
          return { order: existingOrder, replayed: true };
        }
      }

      // 3. Load current user cart and items
      const cart = await tx.cart.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { id: 'asc' },
          include: {
            product: {
              include: {
                category: { select: { id: true, name: true, isActive: true } },
                images: {
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                },
              },
            },
            variant: true,
            customization: true,
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new ApiError(400, 'Your shopping cart is empty.');
    }

    // 4. Resolve delivery address strictly owned by current user
    let address = null;
    if (data.addressId) {
      address = await tx.address.findFirst({
        where: { id: String(data.addressId).trim(), userId, isArchived: false },
      });
      if (!address) {
        throw new ApiError(404, 'Selected delivery address was not found.');
      }
    } else if (data.address) {
      const makeDefault =
        Boolean(data.address.isDefault) ||
        (await tx.address.count({ where: { userId, isArchived: false } })) === 0;
      if (makeDefault) {
        await tx.address.updateMany({
          where: { userId, isArchived: false, isDefault: true },
          data: { isDefault: false },
        });
      }
      address = await tx.address.create({
        data: {
          userId,
          fullName: String(data.address.fullName).trim(),
          phone: String(data.address.phone).trim(),
          addressLine: String(data.address.addressLine).trim(),
          city: String(data.address.city).trim(),
          state: String(data.address.state).trim(),
          postalCode: String(data.address.postalCode).trim(),
          country: String(data.address.country || 'India').trim() || 'India',
          isDefault: makeDefault,
          isArchived: false,
        },
      });
    } else {
      throw new ApiError(400, 'Please select or enter a delivery address.');
    }

    // 5. Aggregate total requested quantities per Product and per ProductVariant
    const productRequirements = new Map();
    const variantRequirements = new Map();
    const preparedOrderItems = [];
    let subtotal = 0;

    for (const item of cart.items) {
      const product = item.product;
      const variant = item.variant;

      if (!product || !product.isActive) {
        throw new ApiError(
          400,
          `Product "${product?.name || 'Unknown'}" is no longer available.`
        );
      }

      if (product.category?.isActive === false) {
        throw new ApiError(
          400,
          `Product "${product.name}" belongs to an inactive category and is unavailable for checkout.`
        );
      }

      if (item.variantId && (!variant || variant.productId !== product.id)) {
        throw new ApiError(
          400,
          `Selected variant for "${product.name}" is no longer available.`
        );
      }

      const prevProd = productRequirements.get(product.id) || {
        name: product.name,
        sku: product.sku,
        qty: 0,
      };
      productRequirements.set(product.id, {
        name: product.name,
        sku: product.sku,
        qty: prevProd.qty + item.quantity,
      });

      if (variant) {
        const prevVar = variantRequirements.get(variant.id) || {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          label: `${product.name} (${variant.name}: ${variant.value})`,
          qty: 0,
        };
        variantRequirements.set(variant.id, {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          label: prevVar.label,
          qty: prevVar.qty + item.quantity,
        });
      }

      const pricing = computeUnitPricing(product, variant);
      const itemSubtotal = roundCurrency(pricing.unitPrice * item.quantity);
      subtotal = roundCurrency(subtotal + itemSubtotal);

      preparedOrderItems.push({
        productId: product.id,
        variantId: variant ? variant.id : null,
        customizationId: item.customization ? item.customization.id : null,
        productName: product.name,
        sku: product.sku,
        imageUrl: product.images?.[0]?.imageUrl || null,
        variantName: variant ? variant.name : null,
        variantValue: variant ? variant.value : null,
        quantity: item.quantity,
        unitPrice: pricing.unitPrice,
        subtotal: itemSubtotal,
        customizationSnapshot: buildCustomizationSnapshot(item.customization),
      });
    }

    // 6. Perform one atomic conditional stock decrement per distinct Product and Variant
    const canReturnProducts = typeof tx.product?.updateManyAndReturn === 'function';
    const canReturnVariants = typeof tx.productVariant?.updateManyAndReturn === 'function';
    const updatedProductSnapshots = new Map();
    const updatedVariantSnapshots = new Map();

    for (const [productId, reqInfo] of productRequirements.entries()) {
      if (canReturnProducts) {
        const rows = await tx.product.updateManyAndReturn({
          where: {
            id: productId,
            isActive: true,
            category: { isActive: true },
            stock: { gte: reqInfo.qty },
          },
          data: { stock: { decrement: reqInfo.qty } },
          select: { id: true, name: true, sku: true, stock: true },
        });
        if (rows.length !== 1) {
          throw new ApiError(
            409,
            `Product "${reqInfo.name}" is unavailable or has insufficient stock. Please review your cart quantities.`
          );
        }
        updatedProductSnapshots.set(productId, rows[0]);
      } else {
        const decremented = await tx.product.updateMany({
          where: {
            id: productId,
            isActive: true,
            category: { isActive: true },
            stock: { gte: reqInfo.qty },
          },
          data: { stock: { decrement: reqInfo.qty } },
        });
        if (decremented.count !== 1) {
          throw new ApiError(
            409,
            `Product "${reqInfo.name}" is unavailable or has insufficient stock. Please review your cart quantities.`
          );
        }
      }
    }

    for (const [variantId, reqVar] of variantRequirements.entries()) {
      if (canReturnVariants) {
        const rows = await tx.productVariant.updateManyAndReturn({
          where: { id: variantId, productId: reqVar.productId, stock: { gte: reqVar.qty } },
          data: { stock: { decrement: reqVar.qty } },
          select: { id: true, productId: true, name: true, value: true, stock: true },
        });
        if (rows.length !== 1) {
          throw new ApiError(
            409,
            `Insufficient stock for "${reqVar.label}". Please review your cart quantities.`
          );
        }
        updatedVariantSnapshots.set(variantId, rows[0]);
      } else {
        const decrementedVar = await tx.productVariant.updateMany({
          where: { id: variantId, productId: reqVar.productId, stock: { gte: reqVar.qty } },
          data: { stock: { decrement: reqVar.qty } },
        });
        if (decrementedVar.count !== 1) {
          throw new ApiError(
            409,
            `Insufficient stock for "${reqVar.label}". Please review your cart quantities.`
          );
        }
      }
    }

    // 7. Authoritative server totals & immutable snapshots
    const shippingCost = computeShippingCost(subtotal, paymentMethod);
    const discount = 0;
    const totalAmount = roundCurrency(subtotal + shippingCost - discount);

    const order = await tx.order.create({
      data: {
        userId,
        addressId: address.id,
        orderNumber: generateOrderNumber(),
        idempotencyKey,
        subtotal,
        shippingCost,
        discount,
        totalAmount,
        orderStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'COD',
        shippingAddress: toAddressSnapshot(address),
        notes: data.notes ? String(data.notes).trim() : null,
        items: {
          create: preparedOrderItems,
        },
        payments: {
          create: {
            paymentMethod: 'COD',
            amount: totalAmount,
            status: 'PENDING',
          },
        },
      },
      include: ORDER_INCLUDE,
    });

    // 8. Record inventory movement history in batch if table exists, then clear cart items
    if (await isInventoryHistoryTableReady(tx)) {
      const customer =
        resolvedActor ||
        (typeof tx.user?.findUnique === 'function'
          ? await tx.user.findUnique({
              where: { id: userId },
              select: { id: true, name: true, email: true },
            })
          : null);
      const reason = `Order placed (${order.orderNumber})`;
      const movementPayloads = [];

      for (const [productId, reqInfo] of productRequirements.entries()) {
        const prod =
          updatedProductSnapshots.get(productId) ||
          (await tx.product.findUnique({
            where: { id: productId },
            select: { id: true, name: true, sku: true, stock: true },
          }));
        if (prod) {
          const newStock = Number(prod.stock);
          movementPayloads.push({
            productId: prod.id,
            variantId: null,
            orderId: order.id,
            performedById: userId,
            productName: prod.name,
            sku: prod.sku,
            variantLabel: null,
            performedByName: customer?.name || null,
            performedByEmail: customer?.email || null,
            movementType: 'ORDER_DEDUCT',
            previousStock: newStock + reqInfo.qty,
            newStock,
            quantityDelta: -reqInfo.qty,
            reason,
          });
        }
      }

      for (const [variantId, reqVar] of variantRequirements.entries()) {
        const returnedVariant = updatedVariantSnapshots.get(variantId);
        const variant =
          returnedVariant ||
          (await tx.productVariant.findUnique({
            where: { id: variantId },
            select: {
              id: true,
              productId: true,
              name: true,
              value: true,
              stock: true,
              product: { select: { name: true, sku: true } },
            },
          }));
        if (variant) {
          const newStock = Number(variant.stock);
          const parentProd = updatedProductSnapshots.get(variant.productId) || variant.product;
          movementPayloads.push({
            productId: variant.productId,
            variantId: variant.id,
            orderId: order.id,
            performedById: userId,
            productName: parentProd?.name || reqVar.productName || 'Product Variant',
            sku: parentProd?.sku || reqVar.sku || 'UNKNOWN',
            variantLabel: `${variant.name}: ${variant.value}`,
            performedByName: customer?.name || null,
            performedByEmail: customer?.email || null,
            movementType: 'ORDER_DEDUCT',
            previousStock: newStock + reqVar.qty,
            newStock,
            quantityDelta: -reqVar.qty,
            reason,
          });
        }
      }

      await recordInventoryMovementsBatch(tx, movementPayloads);
    }

    // Customization records and uploaded photos remain preserved
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

    return { order, replayed: false };
    }, CHECKOUT_TX_OPTIONS);
  } catch (err) {
    // Defensive fallback if simultaneous transactions ever hit the DB unique constraint
    if (idempotencyKey && err?.code === 'P2002') {
      const existingOrder = await db.order.findUnique({
        where: {
          userId_idempotencyKey: { userId, idempotencyKey },
        },
        include: ORDER_INCLUDE,
      });
      if (existingOrder) {
        return { order: existingOrder, replayed: true };
      }
    }
    throw err;
  }
}

async function listUserOrders(userId) {
  return prisma.order.findMany({
    where: { userId },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

async function getUserOrder(userId, identifier) {
  const order = await prisma.order.findFirst({
    where: {
      userId,
      OR: [{ id: identifier }, { orderNumber: identifier }],
    },
    include: ORDER_INCLUDE,
  });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }
  return order;
}

/**
 * Cancels a user's PENDING order atomically and restores Product & Variant stock once.
 */
async function cancelUserOrder(userId, orderId) {
  await isInventoryHistoryTableReady(prisma);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: {
        items: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!existing) {
      throw new ApiError(404, 'Order not found.');
    }

    const transitioned = await tx.order.updateMany({
      where: { id: orderId, userId, orderStatus: 'PENDING' },
      data: { orderStatus: 'CANCELLED' },
    });
    if (transitioned.count !== 1) {
      throw new ApiError(
        400,
        `Only pending orders can be cancelled (current status: ${existing.orderStatus}).`
      );
    }

    await restoreOrderInventory(tx, existing.items, {
      orderId: existing.id,
      orderNumber: existing.orderNumber,
      performedById: userId,
      performedByName: existing.user?.name || null,
      performedByEmail: existing.user?.email || null,
      reason: `Order cancelled by customer (${existing.orderNumber})`,
    });

    return tx.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });
  });
}

function parseDateBoundary(value, endOfDay = false) {
  const raw = String(value).trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const parsed = isDateOnly
    ? new Date(`${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    : new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function listAdminOrders(query = {}, options = {}) {
  const db = options?.db || prisma;
  const {
    search,
    orderStatus,
    paymentStatus,
    paymentMethod,
    startDate,
    endDate,
    sort = 'newest',
    page = 1,
    limit = 15,
  } = query;

  const pageNum = Math.max(1, Number(page) || 1);
  const take = Math.min(50, Math.max(1, Number(limit) || 15));
  const skip = (pageNum - 1) * take;

  const where = {};

  if (orderStatus && String(orderStatus).trim()) {
    where.orderStatus = String(orderStatus).trim().toUpperCase();
  }
  if (paymentStatus && String(paymentStatus).trim()) {
    where.paymentStatus = String(paymentStatus).trim().toUpperCase();
  }
  if (paymentMethod && String(paymentMethod).trim()) {
    where.paymentMethod = String(paymentMethod).trim().toUpperCase();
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
      { orderNumber: { contains: q, mode: 'insensitive' } },
      { user: { name: { contains: q, mode: 'insensitive' } } },
      { user: { email: { contains: q, mode: 'insensitive' } } },
      { user: { phone: { contains: q, mode: 'insensitive' } } },
    ];
  }

  let orderBy = { createdAt: 'desc' };
  if (sort === 'oldest') orderBy = { createdAt: 'asc' };
  if (sort === 'total_desc') orderBy = { totalAmount: 'desc' };
  if (sort === 'total_asc') orderBy = { totalAmount: 'asc' };

  const [orders, total] = await Promise.all([
    db.order.findMany({
      where,
      select: ADMIN_ORDER_LIST_SELECT,
      orderBy,
      skip,
      take,
    }),
    db.order.count({ where }),
  ]);

  return {
    items: orders.map((order) => formatAdminOrder(order, { includeDetails: false })),
    pagination: {
      page: pageNum,
      limit: take,
      total,
      totalPages: Math.ceil(total / take) || 1,
    },
  };
}

async function getAdminOrder(identifier, options = {}) {
  const db = options?.db || prisma;
  const order = await db.order.findFirst({
    where: {
      OR: [{ id: identifier }, { orderNumber: identifier }],
    },
    select: ADMIN_ORDER_SELECT,
  });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }
  return formatAdminOrder(order);
}

async function updateAdminOrderStatus(identifier, rawNextStatus, actor = null) {
  const nextStatus = String(rawNextStatus || '').trim().toUpperCase();
  if (nextStatus === 'CANCELLED') {
    await isInventoryHistoryTableReady(prisma);
  }

  return prisma.$transaction(async (tx) => {
    const lookup = await tx.order.findFirst({
      where: { OR: [{ id: identifier }, { orderNumber: identifier }] },
      select: { id: true },
    });
    if (!lookup) {
      throw new ApiError(404, 'Order not found.');
    }

    await tx.$queryRaw`SELECT id FROM "Order" WHERE "id" = ${lookup.id} FOR UPDATE`;

    const current = await tx.order.findUnique({
      where: { id: lookup.id },
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        paymentMethod: true,
        items: true,
      },
    });
    if (!current) {
      throw new ApiError(404, 'Order not found.');
    }

    const blockReason = getOrderTransitionBlockReason(current, nextStatus);
    if (blockReason) {
      throw new ApiError(400, blockReason);
    }

    const updatedCount = await tx.order.updateMany({
      where: {
        id: current.id,
        orderStatus: current.orderStatus,
        paymentStatus: current.paymentStatus,
      },
      data: { orderStatus: nextStatus },
    });
    if (updatedCount.count !== 1) {
      throw new ApiError(409, 'Order status changed concurrently. Please refresh and try again.');
    }

    // Restore stock exactly once only when transitioning into CANCELLED (including failed-delivery RTO)
    if (nextStatus === 'CANCELLED') {
      const cancelReason =
        current.orderStatus === 'SHIPPED'
          ? `Order returned / cancelled (RTO) by admin (${current.orderNumber})`
          : `Order cancelled by admin (${current.orderNumber})`;
      await restoreOrderInventory(tx, current.items, {
        orderId: current.id,
        orderNumber: current.orderNumber,
        performedById: actor?.id || null,
        performedByName: actor?.name || null,
        performedByEmail: actor?.email || null,
        reason: cancelReason,
      });
    }

    const updated = await tx.order.findUnique({
      where: { id: current.id },
      select: ADMIN_ORDER_SELECT,
    });
    return formatAdminOrder(updated);
  });
}

async function updateAdminOrderPaymentStatus(identifier, payload = {}) {
  const nextPaymentStatus = String(payload.paymentStatus || '').trim().toUpperCase();
  const transactionId =
    payload.transactionId !== undefined && payload.transactionId !== null && String(payload.transactionId).trim()
      ? String(payload.transactionId).trim()
      : null;

  try {
    return await prisma.$transaction(async (tx) => {
      const lookup = await tx.order.findFirst({
        where: { OR: [{ id: identifier }, { orderNumber: identifier }] },
        select: { id: true },
      });
      if (!lookup) {
        throw new ApiError(404, 'Order not found.');
      }

      await tx.$queryRaw`SELECT id FROM "Order" WHERE "id" = ${lookup.id} FOR UPDATE`;

      const current = await tx.order.findUnique({
        where: { id: lookup.id },
        select: {
          id: true,
          orderStatus: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmount: true,
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!current) {
        throw new ApiError(404, 'Order not found.');
      }

      const paymentBlockReason = getPaymentTransitionBlockReason(current, nextPaymentStatus);
      if (paymentBlockReason) {
        throw new ApiError(400, paymentBlockReason);
      }

      await tx.order.update({
        where: { id: current.id },
        data: { paymentStatus: nextPaymentStatus },
      });

      if (current.payments.length > 0) {
        await tx.payment.updateMany({
          where: { orderId: current.id },
          data: { status: nextPaymentStatus },
        });
        if (transactionId) {
          await tx.payment.update({
            where: { id: current.payments[0].id },
            data: { transactionId },
          });
        }
      } else {
        await tx.payment.create({
          data: {
            orderId: current.id,
            paymentMethod: current.paymentMethod || 'COD',
            amount: current.totalAmount,
            status: nextPaymentStatus,
            transactionId,
          },
        });
      }

      const updated = await tx.order.findUnique({
        where: { id: current.id },
        select: ADMIN_ORDER_SELECT,
      });
      return formatAdminOrder(updated);
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw new ApiError(409, 'Transaction reference ID is already linked to another payment.');
    }
    throw err;
  }
}

module.exports = {
  createOrderFromCart,
  listUserOrders,
  getUserOrder,
  cancelUserOrder,
  listAdminOrders,
  getAdminOrder,
  updateAdminOrderStatus,
  updateAdminOrderPaymentStatus,
  ALLOWED_ORDER_TRANSITIONS,
  getOrderTransitionBlockReason,
  getAllowedOrderTransitions,
  getPaymentTransitionBlockReason,
  getAllowedPaymentTransitions,
};
