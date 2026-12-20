const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');

const getOverview = asyncHandler(async (_req, res) => {
  const [totalProducts, activeProducts, totalCategories, totalCustomers, totalOrders, lowStockProducts] =
    await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.category.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'CUSTOMER' } }),
      prisma.order.count(),
      prisma.product.findMany({
        where: { stock: { lte: 10 } },
        select: { id: true, name: true, sku: true, stock: true },
        orderBy: { stock: 'asc' },
        take: 10,
      }),
    ]);

  res.status(200).json({
    success: true,
    data: {
      totalProducts,
      activeProducts,
      totalCategories,
      totalCustomers,
      totalOrders,
      lowStockProducts,
    },
  });
});

module.exports = { getOverview };
