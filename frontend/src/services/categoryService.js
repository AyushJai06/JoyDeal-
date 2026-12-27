import api from './api';

let inflightPublicCategories = null;

export const categoryService = {
  async getAll(params = {}) {
    const includeInactive = params.includeInactive === true || params.includeInactive === 'true';
    if (includeInactive) {
      const { data } = await api.get('/admin/categories');
      return data.data;
    }

    if (!inflightPublicCategories) {
      inflightPublicCategories = api
        .get('/categories')
        .then(({ data }) => data.data)
        .finally(() => {
          inflightPublicCategories = null;
        });
    }
    return inflightPublicCategories;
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
