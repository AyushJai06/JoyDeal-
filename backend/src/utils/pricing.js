const FREE_SHIPPING_THRESHOLD = 699;
const FLAT_SHIPPING_FEE = 79;

function roundCurrency(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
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
 * Applies Joydeal shipping policy: free on subtotals >= ₹699, ₹79 below ₹699, ₹0 when empty.
 */
function computeShippingCost(subtotal) {
  const cleanSubtotal = roundCurrency(subtotal);
  if (cleanSubtotal <= 0) return 0;
  return cleanSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
}

module.exports = {
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_FEE,
  roundCurrency,
  computeUnitPricing,
  computeShippingCost,
};
