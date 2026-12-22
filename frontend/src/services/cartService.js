import api from './api';

export const cartService = {
  async getCart() {
    const { data } = await api.get('/cart');
    return data.data;
  },
  async addItem(payload) {
    const { data } = await api.post('/cart/items', payload);
    return data.data;
  },
  async updateItem(itemId, payload) {
    const { data } = await api.patch(`/cart/items/${itemId}`, payload);
    return data.data;
  },
  async removeItem(itemId) {
    const { data } = await api.delete(`/cart/items/${itemId}`);
    return data.data;
  },
  async clearCart() {
    const { data } = await api.delete('/cart');
    return data.data;
  },
  async uploadCustomizationImage(file) {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/cart/customization-image', formData, {
      timeout: 60000,
    });
    return data.data;
  },
  async cleanupCustomizationImage(publicId) {
    if (!publicId) return { deleted: 0 };
    const { data } = await api.post('/cart/customization-image/cleanup', { publicId });
    return data.data;
  },
};
