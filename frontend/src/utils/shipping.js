export const DELIVERY_CHARGE = 49;
export const PREPAID_FREE_SHIPPING_ABOVE = 499;
export const COD_FREE_SHIPPING_THRESHOLD = 699;

export function roundCurrency(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function normalizePaymentMethod(paymentMethod = 'COD') {
  const normalized = String(paymentMethod || 'COD').trim().toUpperCase();
  return normalized === 'ONLINE' || normalized === 'PREPAID' ? 'ONLINE' : 'COD';
}

/**
 * Mirrors backend Joydeal delivery charges:
 * - Prepaid (ONLINE/PREPAID): ₹49 for subtotal <= ₹499, FREE above ₹499
 * - COD: ₹49 for subtotal < ₹699, FREE for subtotal >= ₹699
 * - Empty/non-positive subtotal: ₹0
 */
export function computeDeliveryCharge(subtotal, paymentMethod = 'COD') {
  const cleanSubtotal = roundCurrency(subtotal);
  if (cleanSubtotal <= 0) return 0;

  if (normalizePaymentMethod(paymentMethod) === 'ONLINE') {
    return cleanSubtotal > PREPAID_FREE_SHIPPING_ABOVE ? 0 : DELIVERY_CHARGE;
  }

  return cleanSubtotal >= COD_FREE_SHIPPING_THRESHOLD ? 0 : DELIVERY_CHARGE;
}

export function computeFreeDeliveryRemaining(subtotal, paymentMethod = 'COD') {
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
