export const STOCK_STATUS_META = {
  IN_STOCK: {
    label: 'In Stock',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  LOW_STOCK: {
    label: 'Low Stock',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  OUT_OF_STOCK: {
    label: 'Out of Stock',
    badgeClass: 'bg-red-50 text-crimson border-crimson/30',
    dotClass: 'bg-crimson',
  },
};

export const ADJUSTMENT_TYPE_META = {
  INCREASE: {
    label: 'Increase Stock',
    shortLabel: 'Increase (+)',
    verb: 'Add units',
  },
  DECREASE: {
    label: 'Decrease Stock',
    shortLabel: 'Decrease (-)',
    verb: 'Remove units',
  },
  SET: {
    label: 'Set Exact Quantity',
    shortLabel: 'Set Exact (=)',
    verb: 'Set stock to',
  },
};

export const MOVEMENT_TYPE_META = {
  INCREASE: {
    label: 'Manual Increase',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  DECREASE: {
    label: 'Manual Decrease',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  SET: {
    label: 'Manual Set',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  ORDER_DEDUCT: {
    label: 'Order Deduct',
    badgeClass: 'bg-stone-100 text-charcoal border-sand',
  },
  ORDER_RESTORE: {
    label: 'Order Restore',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
  },
};

export const ADJUSTMENT_REASON_PRESETS = [
  'New supplier restock received',
  'Physical cycle count adjustment',
  'Damaged or defective units removed',
  'Customer return quality restock',
];

export function deriveStockStatus(stock, threshold = 10) {
  const value = Number(stock || 0);
  if (value <= 0) return 'OUT_OF_STOCK';
  if (value <= threshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export function previewAdjustedStock(currentStock, adjustmentType, rawQuantity) {
  if (rawQuantity === '' || rawQuantity === null || rawQuantity === undefined) {
    return { valid: false, newStock: null, delta: null, error: 'Enter a stock quantity.' };
  }
  const qty = Number(rawQuantity);
  if (!Number.isInteger(qty) || qty < 0 || qty > 1000000) {
    return {
      valid: false,
      newStock: null,
      delta: null,
      error: 'Quantity must be a whole non-negative integer (0 to 1,000,000).',
    };
  }
  if ((adjustmentType === 'INCREASE' || adjustmentType === 'DECREASE') && qty < 1) {
    return {
      valid: false,
      newStock: null,
      delta: null,
      error: 'Adjustment quantity must be at least 1 for increase or decrease.',
    };
  }

  let newStock = currentStock;
  if (adjustmentType === 'INCREASE') newStock = currentStock + qty;
  else if (adjustmentType === 'DECREASE') newStock = currentStock - qty;
  else if (adjustmentType === 'SET') newStock = qty;
  else {
    return { valid: false, newStock: null, delta: null, error: 'Select an adjustment type.' };
  }

  if (newStock < 0) {
    return {
      valid: false,
      newStock,
      delta: newStock - currentStock,
      error: `Stock cannot become negative (current: ${currentStock}, requested decrease: ${qty}).`,
    };
  }

  return {
    valid: true,
    newStock,
    delta: newStock - currentStock,
    error: null,
  };
}

export function formatInventoryDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
