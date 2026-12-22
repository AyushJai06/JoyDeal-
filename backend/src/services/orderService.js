const crypto = require('crypto');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { computeUnitPricing, computeShippingCost, roundCurrency } = require('../utils/pricing');

const ORDER_INCLUDE = {
  items: {
    orderBy: { id: 'asc' },
  },
  payments: {
    orderBy: { createdAt: 'desc' },
  },
};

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

  const idempotencyKey = normalizeIdempotencyKey(data, options);

  try {
    return await prisma.$transaction(async (tx) => {
      // 1. Serialize concurrent checkouts for the same user by locking their Cart row
      await tx.$queryRaw`SELECT id FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;

      // 2. Return any existing order matching this customer's idempotency key before reading cart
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

    // 3. Resolve delivery address strictly owned by current user
    let address = null;
    if (data.addressId) {
      address = await tx.address.findFirst({
        where: { id: String(data.addressId).trim(), userId, isArchived: false },
      });
      if (!address) {
        throw new ApiError(404, 'Selected delivery address was not found.');
      }
    } else if (data.address) {
      const existingCount = await tx.address.count({ where: { userId, isArchived: false } });
      const makeDefault = Boolean(data.address.isDefault) || existingCount === 0;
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

    // 4. Aggregate total requested quantities per Product and per ProductVariant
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

      if (item.variantId && (!variant || variant.productId !== product.id)) {
        throw new ApiError(
          400,
          `Selected variant for "${product.name}" is no longer available.`
        );
      }

      const prevProd = productRequirements.get(product.id) || {
        name: product.name,
        qty: 0,
      };
      productRequirements.set(product.id, {
        name: product.name,
        qty: prevProd.qty + item.quantity,
      });

      if (variant) {
        const prevVar = variantRequirements.get(variant.id) || {
          productId: product.id,
          label: `${product.name} (${variant.name}: ${variant.value})`,
          qty: 0,
        };
        variantRequirements.set(variant.id, {
          productId: product.id,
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

    // 5. Perform one atomic conditional stock decrement per distinct Product and Variant
    for (const [productId, reqInfo] of productRequirements.entries()) {
      const decremented = await tx.product.updateMany({
        where: { id: productId, isActive: true, stock: { gte: reqInfo.qty } },
        data: { stock: { decrement: reqInfo.qty } },
      });
      if (decremented.count !== 1) {
        throw new ApiError(
          409,
          `Insufficient stock for "${reqInfo.name}". Please review your cart quantities.`
        );
      }
    }

    for (const [variantId, reqVar] of variantRequirements.entries()) {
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

    // 6. Authoritative server totals & immutable snapshots
    const shippingCost = computeShippingCost(subtotal);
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

    // 7. Clear cart items only — Customization records and uploaded photos remain preserved
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

    return { order, replayed: false };
    });
  } catch (err) {
    // Defensive fallback if simultaneous transactions ever hit the DB unique constraint
    if (idempotencyKey && err?.code === 'P2002') {
      const existingOrder = await prisma.order.findUnique({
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
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: { items: true },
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

    const restoreByProduct = new Map();
    const restoreByVariant = new Map();
    for (const item of existing.items) {
      if (item.productId) {
        restoreByProduct.set(
          item.productId,
          (restoreByProduct.get(item.productId) || 0) + item.quantity
        );
      }
      if (item.variantId) {
        restoreByVariant.set(
          item.variantId,
          (restoreByVariant.get(item.variantId) || 0) + item.quantity
        );
      }
    }

    for (const [productId, qty] of restoreByProduct.entries()) {
      await tx.product.updateMany({
        where: { id: productId },
        data: { stock: { increment: qty } },
      });
    }

    for (const [variantId, qty] of restoreByVariant.entries()) {
      await tx.productVariant.updateMany({
        where: { id: variantId },
        data: { stock: { increment: qty } },
      });
    }

    return tx.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });
  });
}

module.exports = {
  createOrderFromCart,
  listUserOrders,
  getUserOrder,
  cancelUserOrder,
};
