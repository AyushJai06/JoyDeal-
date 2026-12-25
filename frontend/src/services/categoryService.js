import api from './api';

export const categoryService = {
  async getAll(params = {}) {
    const includeInactive = params.includeInactive === true || params.includeInactive === 'true';
    const { data } = await api.get(includeInactive ? '/admin/categories' : '/categories');
    return data.data;
  },
  async getBySlugOrId(slugOrId) {
    const { data } = await api.get(`/categories/${slugOrId}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/categories', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/categories/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/categories/${id}`);
    return data.data;
  },
};
