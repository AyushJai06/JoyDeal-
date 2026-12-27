const DELIVERY_CHARGE = 49;
const COD_FREE_SHIPPING_THRESHOLD = 699;
const PREPAID_FREE_SHIPPING_ABOVE = 499;

// Backwards-compatible aliases
const FREE_SHIPPING_THRESHOLD = COD_FREE_SHIPPING_THRESHOLD;
const FLAT_SHIPPING_FEE = DELIVERY_CHARGE;

function roundCurrency(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function normalizePaymentMethod(paymentMethod = 'COD') {
  const normalized = String(paymentMethod || 'COD').trim().toUpperCase();
  if (normalized === 'ONLINE' || normalized === 'PREPAID') {
    return 'ONLINE';
  }
  return 'COD';
}

/**
 * Computes authoritative server-side unit price from persisted Product & ProductVariant rows.
 */
function computeUnitPricing(product, variant = null) {
  const regularPrice = roundCurrency(product?.price || 0);
  const rawSale =
    product?.discountPrice !== null && product?.discountPrice !== undefined
      ? roundCurrency(product.discountPrice)
      : null;
  const basePrice = rawSale !== null && rawSale < regularPrice ? rawSale : regularPrice;
  const variantAddon = variant ? roundCurrency(variant.additionalPrice || 0) : 0;
  const unitPrice = roundCurrency(basePrice + variantAddon);

  return {
    regularPrice,
    basePrice,
    variantAddon,
    unitPrice,
  };
}

/**
 * Applies Joydeal delivery charges:
 * - Prepaid (ONLINE/PREPAID): ₹49 for subtotal <= ₹499, FREE above ₹499
 * - COD: ₹49 for subtotal < ₹699, FREE for subtotal >= ₹699
 * - Empty/non-positive subtotal: ₹0
 */
function computeShippingCost(subtotal, paymentMethod = 'COD') {
  const cleanSubtotal = roundCurrency(subtotal);
  if (cleanSubtotal <= 0) return 0;

  if (normalizePaymentMethod(paymentMethod) === 'ONLINE') {
    return cleanSubtotal > PREPAID_FREE_SHIPPING_ABOVE ? 0 : DELIVERY_CHARGE;
  }

  return cleanSubtotal >= COD_FREE_SHIPPING_THRESHOLD ? 0 : DELIVERY_CHARGE;
}

/**
 * Computes remaining subtotal needed to unlock free delivery for the given method.
 */
function computeFreeShippingRemaining(subtotal, paymentMethod = 'COD') {
  const cleanSubtotal = roundCurrency(subtotal);
  if (cleanSubtotal <= 0) return 0;

  if (normalizePaymentMethod(paymentMethod) === 'ONLINE') {
    if (cleanSubtotal > PREPAID_FREE_SHIPPING_ABOVE) return 0;
    return roundCurrency(Math.max(1, PREPAID_FREE_SHIPPING_ABOVE + 1 - cleanSubtotal));
  }

  return cleanSubtotal < COD_FREE_SHIPPING_THRESHOLD
    ? roundCurrency(COD_FREE_SHIPPING_THRESHOLD - cleanSubtotal)
    : 0;
}

function getShippingPolicy() {
  return {
    deliveryCharge: DELIVERY_CHARGE,
    freeThreshold: COD_FREE_SHIPPING_THRESHOLD,
    flatFeeBelowThreshold: DELIVERY_CHARGE,
    cod: {
      deliveryCharge: DELIVERY_CHARGE,
      freeThreshold: COD_FREE_SHIPPING_THRESHOLD,
      thresholdRule: 'GTE',
    },
    prepaid: {
      deliveryCharge: DELIVERY_CHARGE,
      freeAbove: PREPAID_FREE_SHIPPING_ABOVE,
      thresholdRule: 'GT',
    },
  };
}

module.exports = {
  DELIVERY_CHARGE,
  COD_FREE_SHIPPING_THRESHOLD,
  PREPAID_FREE_SHIPPING_ABOVE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_FEE,
  roundCurrency,
  normalizePaymentMethod,
  computeUnitPricing,
  computeShippingCost,
  computeFreeShippingRemaining,
  getShippingPolicy,
};
