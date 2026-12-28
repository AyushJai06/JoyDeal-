import api from './api.js';
import { categoryService } from './categoryService.js';

const HYDRATION_BATCH_SIZE = 50;
const DEFAULT_LIST_CACHE_TTL_MS = 45000;
const MAX_LIST_CACHE_ENTRIES = 25;

function buildPublicListCacheKey(params = {}) {
  const normalized = Object.entries(params)
    .filter(
      ([key, value]) =>
        key !== 'forceRefresh' &&
        value !== undefined &&
        value !== null &&
        value !== ''
    )
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(normalized);
}

function createAbortError() {
  const err = new Error('Request aborted');
  err.name = 'AbortError';
  err.code = 'ERR_CANCELED';
  return err;
}

function raceWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (res) => {
        signal.removeEventListener('abort', onAbort);
        resolve(res);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export function createProductService({
  client = api,
  onCatalogMutated,
  listCacheTtlMs = DEFAULT_LIST_CACHE_TTL_MS,
  now = () => Date.now(),
} = {}) {
  const listCache = new Map();
  const inflightListRequests = new Map();
  let cacheEpoch = 0;

  const invalidatePublicCache = () => {
    cacheEpoch += 1;
    listCache.clear();
    inflightListRequests.clear();
  };

  if (!onCatalogMutated && typeof categoryService?.subscribeCacheInvalidation === 'function') {
    categoryService.subscribeCacheInvalidation(() => invalidatePublicCache());
  }

  const invalidate =
    onCatalogMutated ||
    (() => {
      invalidatePublicCache();
      categoryService.invalidatePublicCache();
    });

  return {
    invalidatePublicCache,

    async getAll(params = {}, requestOptions = {}) {
      const { signal } = requestOptions || {};
      const includeInactive =
        params.includeInactive === true || params.includeInactive === 'true';
      const hasIds = params.ids !== undefined;
      const forceRefresh = params.forceRefresh === true;

      if (includeInactive || hasIds) {
        const { forceRefresh: _ignored, ...cleanParams } = params;
        const { data } = await client.get('/products', {
          params: cleanParams,
          ...(signal ? { signal } : {}),
        });
        return { items: data.data, pagination: data.pagination };
      }

      const { forceRefresh: _ignoredForce, ...queryParams } = params;
      const cacheKey = buildPublicListCacheKey(queryParams);
      const currentTime = now();

      if (forceRefresh) {
        cacheEpoch += 1;
        listCache.delete(cacheKey);
        inflightListRequests.delete(cacheKey);
      } else if (listCacheTtlMs > 0) {
        const cached = listCache.get(cacheKey);
        if (cached && cached.expiresAt > currentTime) {
          if (signal?.aborted) {
            throw createAbortError();
          }
          return cached.value;
        }
        if (cached) {
          listCache.delete(cacheKey);
        }
      }

      let activeRequest = inflightListRequests.get(cacheKey);
      if (!activeRequest) {
        const requestEpoch = cacheEpoch;
        activeRequest = client
          .get('/products', { params: queryParams })
          .then(({ data }) => {
            const payload = { items: data.data, pagination: data.pagination };
            if (requestEpoch === cacheEpoch && listCacheTtlMs > 0) {
              if (listCache.size >= MAX_LIST_CACHE_ENTRIES) {
                const oldestKey = listCache.keys().next().value;
                if (oldestKey !== undefined) {
                  listCache.delete(oldestKey);
                }
              }
              listCache.set(cacheKey, {
                value: payload,
                expiresAt: now() + listCacheTtlMs,
              });
            }
            return payload;
          })
          .finally(() => {
            if (inflightListRequests.get(cacheKey) === activeRequest) {
              inflightListRequests.delete(cacheKey);
            }
          });
        inflightListRequests.set(cacheKey, activeRequest);
      }

      return raceWithSignal(activeRequest, signal);
    },
    async getByIds(ids = [], requestOptions = {}) {
      const { signal } = requestOptions || {};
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
            ...(signal ? { signal } : {}),
          });
          return Array.isArray(data.data) ? data.data : [];
        })
      );

      return responses.flat();
    },
    async getBySlugOrId(slugOrId, requestOptions = {}) {
      const { signal } = requestOptions || {};
      const { data } = await client.get(
        `/products/${slugOrId}`,
        signal ? { signal } : undefined
      );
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
