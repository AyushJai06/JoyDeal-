import api from './api';

export const productService = {
  async getAll(params = {}) {
    const { data } = await api.get('/products', { params });
    return { items: data.data, pagination: data.pagination };
  },
  async getBySlugOrId(slugOrId) {
    const { data } = await api.get(`/products/${slugOrId}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/products', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/products/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/products/${id}`);
    return data.data;
  },
};
