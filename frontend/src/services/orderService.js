import api from './api';

export const orderService = {
  async getOrders() {
    const { data } = await api.get('/orders');
    return data.data;
  },
  async getOrder(orderNumberOrId) {
    const { data } = await api.get(`/orders/${orderNumberOrId}`);
    return data.data;
  },
  async placeOrder(payload, { idempotencyKey } = {}) {
    const body = idempotencyKey ? { ...payload, idempotencyKey } : payload;
    const { data } = await api.post('/orders', body, {
      timeout: 45000,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return data.data;
  },
  async cancelOrder(orderId) {
    const { data } = await api.patch(`/orders/${orderId}/cancel`);
    return data.data;
  },
};
