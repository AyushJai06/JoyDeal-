const asyncHandler = require('../utils/asyncHandler');
const orderService = require('../services/orderService');

const listOrders = asyncHandler(async (req, res) => {
  const orders = await orderService.listUserOrders(req.user.id);
  res.status(200).json({ success: true, data: orders });
});

const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getUserOrder(req.user.id, req.params.orderNumberOrId);
  res.status(200).json({ success: true, data: order });
});

const createOrder = asyncHandler(async (req, res) => {
  const { order, replayed } = await orderService.createOrderFromCart(req.user.id, req.body, {
    headerKey: req.get('idempotency-key'),
    actor: req.user,
  });
  res.status(replayed ? 200 : 201).json({
    success: true,
    replayed,
    message: replayed
      ? 'Existing order returned for this checkout request.'
      : 'Order placed successfully.',
    data: order,
  });
});

const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelUserOrder(req.user.id, req.params.id);
  res.status(200).json({
    success: true,
    message: 'Order cancelled and inventory restored.',
    data: order,
  });
});

module.exports = {
  listOrders,
  getOrder,
  createOrder,
  cancelOrder,
};
