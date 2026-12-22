const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { roundCurrency } = require('../utils/pricing');
const { isUserLifecycleColumnsReady } = require('../utils/userLifecycle');

/**
 * Customer Order Value rule:
 * - Includes active non-cancelled orders (PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED).
 * - Excludes CANCELLED orders as well as FAILED and REFUNDED payment states.
 * - Aggregates Order.totalAmount once per order (never summing multiple Payment attempts).
 */
const CUSTOMER_ORDER_VALUE_WHERE = {
  orderStatus: { not: 'CANCELLED' },
  paymentStatus: { notIn: ['FAILED', 'REFUNDED'] },
};

/**
 * Collected (Recognized) Revenue rule:
 * - Includes only non-cancelled orders whose payment has actually been marked PAID.
 * - Excludes unpaid COD (PENDING), CANCELLED, FAILED, and REFUNDED orders.
 */
const COLLECTED_REVENUE_WHERE = {
  orderStatus: { not: 'CANCELLED' },
  paymentStatus: 'PAID',
};

const ORDER_VALUE_RULE_DESCRIPTION =
  'Includes non-cancelled orders (PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED) excluding FAILED and REFUNDED payments.';
const COLLECTED_REVENUE_RULE_DESCRIPTION =
  'Includes non-cancelled orders with paymentStatus = PAID only (unpaid COD PENDING orders are excluded).';

function isIncludedInOrderValue(order) {
  if (!order) return false;
  return (
    order.orderStatus !== 'CANCELLED' &&
    order.paymentStatus !== 'FAILED' &&
    order.paymentStatus !== 'REFUNDED'
  );
}

function isCollectedRevenueOrder(order) {
  if (!order) return false;
  return order.orderStatus !== 'CANCELLED' && order.paymentStatus === 'PAID';
}

function buildSafeUserSelect(lifecycleReady) {
  return {
    id: true,
    name: true,
    email: true,
    phone: true,
    role: true,
    createdAt: true,
    updatedAt: true,
    ...(lifecycleReady ? { isActive: true, lastLoginAt: true } : {}),
  };
}

function pickLastActivityAt({ lastLoginAt, lastOrderAt, updatedAt, createdAt }) {
  const timestamps = [lastLoginAt, lastOrderAt, updatedAt, createdAt]
    .filter(Boolean)
    .map((v) => new Date(v).getTime())
    .filter((t) => !Number.isNaN(t));
  if (timestamps.length === 0) return null;
  return new Date(Math.max(...timestamps)).toISOString();
}

async function getCustomerSummary(lifecycleReady) {
  const [totalCustomers, activeCount, customersWithOrders, orderValueAgg, collectedAgg] =
    await Promise.all([
      prisma.user.count({ where: { role: 'CUSTOMER' } }),
      lifecycleReady
        ? prisma.user.count({ where: { role: 'CUSTOMER', isActive: true } })
        : prisma.user.count({ where: { role: 'CUSTOMER' } }),
      prisma.user.count({ where: { role: 'CUSTOMER', orders: { some: {} } } }),
      prisma.order.aggregate({
        where: {
          ...CUSTOMER_ORDER_VALUE_WHERE,
          user: { role: 'CUSTOMER' },
        },
        _sum: { totalAmount: true },
      }),
      prisma.order.aggregate({
        where: {
          ...COLLECTED_REVENUE_WHERE,
          user: { role: 'CUSTOMER' },
        },
        _sum: { totalAmount: true },
      }),
    ]);

  const activeCustomers = lifecycleReady ? activeCount : totalCustomers;
  const inactiveCustomers = Math.max(0, totalCustomers - activeCustomers);

  return {
    totalCustomers,
    activeCustomers,
    inactiveCustomers,
    customersWithOrders,
    totalCustomerOrderValue: roundCurrency(Number(orderValueAgg?._sum?.totalAmount || 0)),
    totalCollectedRevenue: roundCurrency(Number(collectedAgg?._sum?.totalAmount || 0)),
    lifecycleColumnsReady: lifecycleReady,
    orderValueRuleDescription: ORDER_VALUE_RULE_DESCRIPTION,
    collectedRevenueRuleDescription: COLLECTED_REVENUE_RULE_DESCRIPTION,
  };
}

function formatCustomerRow(user, metrics = {}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || null,
    isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    orderCount: Number(user._count?.orders || 0),
    addressCount: Number(user._count?.addresses || 0),
    totalOrderValue: roundCurrency(Number(metrics.totalOrderValue || 0)),
    collectedRevenue: roundCurrency(Number(metrics.collectedRevenue || 0)),
    lastOrderAt: metrics.lastOrderAt || null,
  };
}

async function listAdminCustomers(query = {}) {
  const {
    search,
    status,
    orderFilter,
    sort = 'newest',
    page = 1,
    limit = 15,
  } = query;

  const pageNum = Math.max(1, Number(page) || 1);
  const take = Math.min(50, Math.max(1, Number(limit) || 15));
  const skip = (pageNum - 1) * take;

  const lifecycleReady = await isUserLifecycleColumnsReady(prisma);
  const where = { role: 'CUSTOMER' };

  if (status && String(status).trim()) {
    const normalizedStatus = String(status).trim().toUpperCase();
    if (lifecycleReady) {
      where.isActive = normalizedStatus === 'ACTIVE';
    } else if (normalizedStatus === 'INACTIVE') {
      where.id = '__no_inactive_before_migration__';
    }
  }

  if (orderFilter && String(orderFilter).trim()) {
    const normalizedOrderFilter = String(orderFilter).trim().toUpperCase();
    if (normalizedOrderFilter === 'WITH_ORDERS') {
      where.orders = { some: {} };
    } else if (normalizedOrderFilter === 'NO_ORDERS') {
      where.orders = { none: {} };
    }
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
    ];
  }

  const customerSelect = {
    ...buildSafeUserSelect(lifecycleReady),
    _count: {
      select: {
        orders: true,
        addresses: { where: { isArchived: false } },
      },
    },
  };

  let customers = [];
  let total = 0;

  if (sort === 'order_value_desc' || sort === 'spent_desc') {
    const matchingUsers = await prisma.user.findMany({
      where,
      select: { id: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    total = matchingUsers.length;

    if (total > 0) {
      const matchingIds = matchingUsers.map((u) => u.id);
      const orderValueGroups = await prisma.order.groupBy({
        by: ['userId'],
        where: {
          userId: { in: matchingIds },
          ...CUSTOMER_ORDER_VALUE_WHERE,
        },
        _sum: { totalAmount: true },
      });
      const valueLookup = new Map(
        orderValueGroups.map((g) => [g.userId, Number(g._sum?.totalAmount || 0)])
      );

      matchingUsers.sort((a, b) => {
        const diff = (valueLookup.get(b.id) || 0) - (valueLookup.get(a.id) || 0);
        if (diff !== 0) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      const pageIds = matchingUsers.slice(skip, skip + take).map((u) => u.id);
      if (pageIds.length > 0) {
        const pageRows = await prisma.user.findMany({
          where: { id: { in: pageIds }, role: 'CUSTOMER' },
          select: customerSelect,
        });
        const rowMap = new Map(pageRows.map((row) => [row.id, row]));
        customers = pageIds.map((id) => rowMap.get(id)).filter(Boolean);
      }
    }
  } else {
    let orderBy = [{ createdAt: 'desc' }];
    if (sort === 'oldest') orderBy = [{ createdAt: 'asc' }];
    if (sort === 'name_asc') orderBy = [{ name: 'asc' }, { createdAt: 'desc' }];
    if (sort === 'orders_desc') orderBy = [{ orders: { _count: 'desc' } }, { createdAt: 'desc' }];

    [customers, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: customerSelect,
        orderBy,
        skip,
        take,
      }),
      prisma.user.count({ where }),
    ]);
  }

  const pageIds = customers.map((c) => c.id);
  let orderValueByUser = new Map();
  let collectedByUser = new Map();
  let lastOrderByUser = new Map();

  if (pageIds.length > 0) {
    const [orderValueGroups, collectedGroups, lastOrderGroups] = await Promise.all([
      prisma.order.groupBy({
        by: ['userId'],
        where: { userId: { in: pageIds }, ...CUSTOMER_ORDER_VALUE_WHERE },
        _sum: { totalAmount: true },
      }),
      prisma.order.groupBy({
        by: ['userId'],
        where: { userId: { in: pageIds }, ...COLLECTED_REVENUE_WHERE },
        _sum: { totalAmount: true },
      }),
      prisma.order.groupBy({
        by: ['userId'],
        where: { userId: { in: pageIds } },
        _max: { createdAt: true },
      }),
    ]);

    orderValueByUser = new Map(
      orderValueGroups.map((g) => [g.userId, Number(g._sum?.totalAmount || 0)])
    );
    collectedByUser = new Map(
      collectedGroups.map((g) => [g.userId, Number(g._sum?.totalAmount || 0)])
    );
    lastOrderByUser = new Map(lastOrderGroups.map((g) => [g.userId, g._max?.createdAt || null]));
  }

  const summary = await getCustomerSummary(lifecycleReady);

  return {
    items: customers.map((user) =>
      formatCustomerRow(user, {
        totalOrderValue: orderValueByUser.get(user.id) || 0,
        collectedRevenue: collectedByUser.get(user.id) || 0,
        lastOrderAt: lastOrderByUser.get(user.id) || null,
      })
    ),
    summary,
    pagination: {
      page: pageNum,
      limit: take,
      total,
      totalPages: Math.ceil(total / take) || 1,
    },
  };
}

async function getAdminCustomer(customerId) {
  const lifecycleReady = await isUserLifecycleColumnsReady(prisma);

  const user = await prisma.user.findFirst({
    where: { id: customerId, role: 'CUSTOMER' },
    select: {
      ...buildSafeUserSelect(lifecycleReady),
      addresses: {
        where: { isArchived: false },
        orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          fullName: true,
          phone: true,
          addressLine: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
          isDefault: true,
        },
      },
      orders: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          subtotal: true,
          shippingCost: true,
          discount: true,
          totalAmount: true,
          orderStatus: true,
          paymentStatus: true,
          paymentMethod: true,
          createdAt: true,
          items: {
            select: { quantity: true },
          },
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              paymentMethod: true,
              status: true,
              transactionId: true,
              createdAt: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new ApiError(404, 'Customer account not found.');
  }

  const orders = (user.orders || []).map((order) => {
    const itemCount = (order.items || []).reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      subtotal: Number(order.subtotal),
      shippingCost: Number(order.shippingCost),
      discount: Number(order.discount),
      totalAmount: Number(order.totalAmount),
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      itemCount,
      latestPayment: order.payments?.[0] || null,
      createdAt: order.createdAt,
    };
  });

  const completedOrders = orders.filter((o) => o.orderStatus === 'DELIVERED').length;
  const cancelledOrders = orders.filter((o) => o.orderStatus === 'CANCELLED').length;
  const totalOrderValue = roundCurrency(
    orders.filter(isIncludedInOrderValue).reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)
  );
  const collectedRevenue = roundCurrency(
    orders.filter(isCollectedRevenueOrder).reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)
  );
  const lastOrderAt = orders[0]?.createdAt || null;

  return {
    customer: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || null,
      role: user.role,
      isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt || null,
    },
    stats: {
      totalOrders: orders.length,
      completedOrders,
      cancelledOrders,
      activeOrders: orders.length - cancelledOrders,
      totalOrderValue,
      collectedRevenue,
      lastOrderAt,
      lastActivityAt: pickLastActivityAt({
        lastLoginAt: user.lastLoginAt,
        lastOrderAt,
        updatedAt: user.updatedAt,
        createdAt: user.createdAt,
      }),
      savedAddressCount: (user.addresses || []).length,
    },
    addresses: user.addresses || [],
    orders,
    lifecycleColumnsReady: lifecycleReady,
    orderValueRuleDescription: ORDER_VALUE_RULE_DESCRIPTION,
    collectedRevenueRuleDescription: COLLECTED_REVENUE_RULE_DESCRIPTION,
  };
}

async function updateCustomerStatus(customerId, data, adminUser = null) {
  if (adminUser?.id && customerId === adminUser.id) {
    throw new ApiError(403, 'Administrators cannot deactivate or modify their own account status.');
  }

  const target = await prisma.user.findUnique({
    where: { id: customerId },
    select: { id: true, role: true },
  });

  if (!target) {
    throw new ApiError(404, 'Customer account not found.');
  }

  if (target.role !== 'CUSTOMER') {
    throw new ApiError(403, 'Administrator accounts cannot be modified through customer management.');
  }

  const lifecycleReady = await isUserLifecycleColumnsReady(prisma);
  if (!lifecycleReady) {
    throw new ApiError(
      409,
      'Customer account status updates require applying the pending User lifecycle migration first.'
    );
  }

  await prisma.user.update({
    where: { id: customerId },
    data: { isActive: Boolean(data.isActive) },
    select: { id: true },
  });

  return getAdminCustomer(customerId);
}

module.exports = {
  CUSTOMER_ORDER_VALUE_WHERE,
  COLLECTED_REVENUE_WHERE,
  ORDER_VALUE_RULE_DESCRIPTION,
  COLLECTED_REVENUE_RULE_DESCRIPTION,
  isIncludedInOrderValue,
  isCollectedRevenueOrder,
  listAdminCustomers,
  getAdminCustomer,
  updateCustomerStatus,
};
