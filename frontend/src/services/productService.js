import api from './api.js';
import { categoryService } from './categoryService.js';

const HYDRATION_BATCH_SIZE = 50;

export function createProductService({ client = api, onCatalogMutated } = {}) {
  const invalidate = onCatalogMutated || (() => categoryService.invalidatePublicCache());

  return {
    async getAll(params = {}) {
      const { data } = await client.get('/products', { params });
      return { items: data.data, pagination: data.pagination };
    },
    async getByIds(ids = []) {
      const uniqueIds = Array.from(
        new Set(
          (Array.isArray(ids) ? ids : [])
            .map((id) => (typeof id === 'string' ? id.trim() : ''))
            .filter(Boolean)
        )
      );
      if (uniqueIds.length === 0) return [];

      const batches = [];
      for (let i = 0; i < uniqueIds.length; i += HYDRATION_BATCH_SIZE) {
        batches.push(uniqueIds.slice(i, i + HYDRATION_BATCH_SIZE));
      }

      const responses = await Promise.all(
        batches.map(async (batch) => {
          const { data } = await client.get('/products', {
            params: { ids: batch.join(',') },
          });
          return Array.isArray(data.data) ? data.data : [];
        })
      );

      return responses.flat();
    },
    async getBySlugOrId(slugOrId) {
      const { data } = await client.get(`/products/${slugOrId}`);
      return data.data;
    },
    async create(payload) {
      const { data } = await client.post('/products', payload);
      invalidate();
      return data.data;
    },
    async update(id, payload) {
      const { data } = await client.put(`/products/${id}`, payload);
      invalidate();
      return data.data;
    },
    async remove(id) {
      const { data } = await client.delete(`/products/${id}`);
      invalidate();
      return data.data;
    },
  };
}

export const productService = createProductService();
