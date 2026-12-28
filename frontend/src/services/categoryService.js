import api from './api.js';

export function createCategoryService({ client = api } = {}) {
  let publicCategoriesCache = null;
  let inflightPublicCategories = null;
  let cacheEpoch = 0;
  const cacheInvalidationListeners = new Set();

  return {
    subscribeCacheInvalidation(listener) {
      cacheInvalidationListeners.add(listener);
      return () => cacheInvalidationListeners.delete(listener);
    },

    invalidatePublicCache() {
      cacheEpoch += 1;
      publicCategoriesCache = null;
      inflightPublicCategories = null;
      for (const listener of cacheInvalidationListeners) {
        try {
          listener();
        } catch {
          // Ignore subscriber cleanup errors
        }
      }
    },

    async getAll(params = {}) {
      const includeInactive = params.includeInactive === true || params.includeInactive === 'true';
      const forceRefresh = params.forceRefresh === true;

      if (includeInactive) {
        const { data } = await client.get('/admin/categories');
        return data.data;
      }

      if (forceRefresh) {
        cacheEpoch += 1;
        publicCategoriesCache = null;
        inflightPublicCategories = null;
      }

      if (publicCategoriesCache !== null) {
        return publicCategoriesCache;
      }

      if (!inflightPublicCategories) {
        const requestEpoch = cacheEpoch;
        let currentRequest = null;
        currentRequest = client
          .get('/categories')
          .then(({ data }) => {
            const normalized = Array.isArray(data.data) ? data.data : [];
            if (requestEpoch === cacheEpoch) {
              publicCategoriesCache = normalized;
            }
            return normalized;
          })
          .finally(() => {
            if (inflightPublicCategories === currentRequest) {
              inflightPublicCategories = null;
            }
          });
        inflightPublicCategories = currentRequest;
      }

      return inflightPublicCategories;
    },

    async getBySlugOrId(slugOrId) {
      const { data } = await client.get(`/categories/${slugOrId}`);
      return data.data;
    },

    async create(payload) {
      const { data } = await client.post('/categories', payload);
      this.invalidatePublicCache();
      return data.data;
    },

    async update(id, payload) {
      const { data } = await client.put(`/categories/${id}`, payload);
      this.invalidatePublicCache();
      return data.data;
    },

    async remove(id) {
      const { data } = await client.delete(`/categories/${id}`);
      this.invalidatePublicCache();
      return data.data;
    },
  };
}

export const categoryService = createCategoryService();
