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
  async placeOrder(payload) {
    const { data } = await api.post('/orders', payload);
    return data.data;
  },
  async cancelOrder(orderId) {
    const { data } = await api.patch(`/orders/${orderId}/cancel`);
    return data.data;
  },
};
