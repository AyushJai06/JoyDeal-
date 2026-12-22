const LOW_STOCK_THRESHOLD = 10;
const VALID_STOCK_STATUSES = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'];
const VALID_ADJUSTMENT_TYPES = ['INCREASE', 'DECREASE', 'SET'];
const VALID_MOVEMENT_TYPES = ['INCREASE', 'DECREASE', 'SET', 'ORDER_DEDUCT', 'ORDER_RESTORE'];
const VALID_INVENTORY_SORTS = ['updated_desc', 'stock_asc', 'stock_desc', 'name_asc', 'created_desc'];

function validateInventoryListQuery(_body, req) {
  const errors = [];
  const q = req?.query || {};

  if (q.page !== undefined && q.page !== '') {
    const pageNum = Number(q.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer.' });
    }
  }

  if (q.limit !== undefined && q.limit !== '') {
    const limitNum = Number(q.limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 50) {
      errors.push({ field: 'limit', message: 'Limit must be between 1 and 50.' });
    }
  }

  if (q.search !== undefined && String(q.search).length > 100) {
    errors.push({ field: 'search', message: 'Search query must be 100 characters or less.' });
  }

  if (q.categoryId !== undefined && String(q.categoryId).length > 100) {
    errors.push({ field: 'categoryId', message: 'Invalid category filter.' });
  }

  if (q.stockStatus !== undefined && String(q.stockStatus).trim() !== '') {
    const status = String(q.stockStatus).trim().toUpperCase();
    if (!VALID_STOCK_STATUSES.includes(status)) {
      errors.push({
        field: 'stockStatus',
        message: `Invalid stockStatus "${status}". Allowed: ${VALID_STOCK_STATUSES.join(', ')}.`,
      });
    }
  }

  if (q.sort !== undefined && String(q.sort).trim() !== '') {
    const sort = String(q.sort).trim();
    if (!VALID_INVENTORY_SORTS.includes(sort)) {
      errors.push({ field: 'sort', message: `Invalid sort option "${sort}".` });
    }
  }

  return errors;
}

function validateAdjustInventory(body) {
  const errors = [];

  const rawType = body?.adjustmentType !== undefined && body?.adjustmentType !== null
    ? String(body.adjustmentType).trim().toUpperCase()
    : '';
  if (!rawType || !VALID_ADJUSTMENT_TYPES.includes(rawType)) {
    errors.push({
      field: 'adjustmentType',
      message: `Please specify adjustmentType (${VALID_ADJUSTMENT_TYPES.join(', ')}).`,
    });
  }

  const rawQty = body?.quantity;
  const qtyNum = rawQty === '' || rawQty === null || rawQty === undefined ? NaN : Number(rawQty);
  if (!Number.isInteger(qtyNum) || qtyNum < 0 || qtyNum > 1000000) {
    errors.push({
      field: 'quantity',
      message: 'Stock quantity must be a non-negative integer (0 to 1,000,000).',
    });
  } else if ((rawType === 'INCREASE' || rawType === 'DECREASE') && qtyNum < 1) {
    errors.push({
      field: 'quantity',
      message: 'Adjustment quantity must be at least 1 for increase or decrease.',
    });
  }

  if (body?.variantId !== undefined && body?.variantId !== null && typeof body.variantId !== 'string') {
    errors.push({ field: 'variantId', message: 'variantId must be a valid string.' });
  }

  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!reason || reason.length < 3) {
    errors.push({
      field: 'reason',
      message: 'Please provide an adjustment reason (at least 3 characters).',
    });
  } else if (reason.length > 300) {
    errors.push({
      field: 'reason',
      message: 'Adjustment reason must be 300 characters or less.',
    });
  }

  return errors;
}

function validateInventoryHistoryQuery(_body, req) {
  const errors = [];
  const q = req?.query || {};

  if (q.page !== undefined && q.page !== '') {
    const pageNum = Number(q.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer.' });
    }
  }

  if (q.limit !== undefined && q.limit !== '') {
    const limitNum = Number(q.limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 50) {
      errors.push({ field: 'limit', message: 'Limit must be between 1 and 50.' });
    }
  }

  if (q.search !== undefined && String(q.search).length > 100) {
    errors.push({ field: 'search', message: 'Search query must be 100 characters or less.' });
  }

  if (q.movementType !== undefined && String(q.movementType).trim() !== '') {
    const mt = String(q.movementType).trim().toUpperCase();
    if (!VALID_MOVEMENT_TYPES.includes(mt)) {
      errors.push({ field: 'movementType', message: `Invalid movementType "${mt}".` });
    }
  }

  let parsedStart = null;
  let parsedEnd = null;
  if (q.startDate !== undefined && String(q.startDate).trim() !== '') {
    const raw = String(q.startDate).trim();
    parsedStart = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00.000Z`) : new Date(raw);
    if (Number.isNaN(parsedStart.getTime())) {
      errors.push({ field: 'startDate', message: 'Invalid startDate format.' });
    }
  }
  if (q.endDate !== undefined && String(q.endDate).trim() !== '') {
    const raw = String(q.endDate).trim();
    parsedEnd = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59.999Z`) : new Date(raw);
    if (Number.isNaN(parsedEnd.getTime())) {
      errors.push({ field: 'endDate', message: 'Invalid endDate format.' });
    }
  }
  if (parsedStart && parsedEnd && !Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
    if (parsedStart.getTime() > parsedEnd.getTime()) {
      errors.push({ field: 'startDate', message: 'Start date cannot be after end date.' });
    }
  }

  return errors;
}

module.exports = {
  LOW_STOCK_THRESHOLD,
  VALID_STOCK_STATUSES,
  VALID_ADJUSTMENT_TYPES,
  VALID_MOVEMENT_TYPES,
  validateInventoryListQuery,
  validateAdjustInventory,
  validateInventoryHistoryQuery,
};
