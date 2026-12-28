import api from './api.js';

const DEFAULT_SLIDES_CACHE_TTL_MS = 45000;

export function createDisplayPanelService({
  client = api,
  cacheTtlMs = DEFAULT_SLIDES_CACHE_TTL_MS,
  now = () => Date.now(),
} = {}) {
  let slidesCache = null;
  let cacheExpiresAt = 0;
  let inflightSlides = null;
  let cacheEpoch = 0;

  return {
    invalidateCache() {
      cacheEpoch += 1;
      slidesCache = null;
      cacheExpiresAt = 0;
      inflightSlides = null;
    },

    async getActiveSlides({ forceRefresh = false } = {}) {
      if (forceRefresh) {
        cacheEpoch += 1;
        slidesCache = null;
        cacheExpiresAt = 0;
        inflightSlides = null;
      }

      if (slidesCache !== null && cacheExpiresAt > now()) {
        return slidesCache;
      }
      if (slidesCache !== null) {
        slidesCache = null;
        cacheExpiresAt = 0;
      }

      if (!inflightSlides) {
        const requestEpoch = cacheEpoch;
        let currentRequest = null;
        currentRequest = client
          .get('/display-panel/slides')
          .then(({ data }) => {
            const normalized = Array.isArray(data.data) ? data.data : [];
            if (requestEpoch === cacheEpoch && cacheTtlMs > 0) {
              slidesCache = normalized;
              cacheExpiresAt = now() + cacheTtlMs;
            }
            return normalized;
          })
          .finally(() => {
            if (inflightSlides === currentRequest) {
              inflightSlides = null;
            }
          });
        inflightSlides = currentRequest;
      }

      return inflightSlides;
    },
  };
}

export const displayPanelService = createDisplayPanelService();
