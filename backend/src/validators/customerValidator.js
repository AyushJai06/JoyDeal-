const VALID_ACCOUNT_STATUSES = ['ACTIVE', 'INACTIVE'];
const VALID_ORDER_FILTERS = ['WITH_ORDERS', 'NO_ORDERS'];
const VALID_CUSTOMER_SORTS = [
  'newest',
  'oldest',
  'name_asc',
  'orders_desc',
  'order_value_desc',
  'spent_desc',
];

function validateCustomerListQuery(_body, req) {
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

  if (q.status !== undefined && String(q.status).trim() !== '') {
    const status = String(q.status).trim().toUpperCase();
    if (!VALID_ACCOUNT_STATUSES.includes(status)) {
      errors.push({
        field: 'status',
        message: `Invalid status "${status}". Allowed: ${VALID_ACCOUNT_STATUSES.join(', ')}.`,
      });
    }
  }

  if (q.orderFilter !== undefined && String(q.orderFilter).trim() !== '') {
    const filter = String(q.orderFilter).trim().toUpperCase();
    if (!VALID_ORDER_FILTERS.includes(filter)) {
      errors.push({
        field: 'orderFilter',
        message: `Invalid orderFilter "${filter}". Allowed: ${VALID_ORDER_FILTERS.join(', ')}.`,
      });
    }
  }

  if (q.sort !== undefined && String(q.sort).trim() !== '') {
    const sort = String(q.sort).trim();
    if (!VALID_CUSTOMER_SORTS.includes(sort)) {
      errors.push({
        field: 'sort',
        message: `Invalid sort option "${sort}". Allowed: ${VALID_CUSTOMER_SORTS.join(', ')}.`,
      });
    }
  }

  return errors;
}

function validateCustomerStatusUpdate(body) {
  const errors = [];

  if (typeof body?.isActive !== 'boolean') {
    errors.push({
      field: 'isActive',
      message: 'isActive must be explicitly set to true or false.',
    });
  }

  if (body?.reason !== undefined && body?.reason !== null) {
    const reason = String(body.reason).trim();
    if (reason.length > 300) {
      errors.push({ field: 'reason', message: 'Reason must be 300 characters or less.' });
    }
  }

  return errors;
}

module.exports = {
  VALID_ACCOUNT_STATUSES,
  VALID_ORDER_FILTERS,
  VALID_CUSTOMER_SORTS,
  validateCustomerListQuery,
  validateCustomerStatusUpdate,
};
