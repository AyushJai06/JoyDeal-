import api from './api';

export const adminService = {
  async getOverview() {
    const { data } = await api.get('/admin/overview');
    return data.data;
  },
  async getProducts(params = {}) {
    const { data } = await api.get('/admin/products', { params });
    return { items: data.data, pagination: data.pagination };
  },
  async uploadProductImage(file, onUploadProgress) {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/admin/uploads/product-image', formData, {
      timeout: 45000,
      onUploadProgress,
    });
    return data.data;
  },
  async cleanupProductImages(publicIds = []) {
    if (!Array.isArray(publicIds) || publicIds.length === 0) return { requested: 0 };
    const { data } = await api.post('/admin/uploads/cleanup', { publicIds });
    return data.data;
  },
};
