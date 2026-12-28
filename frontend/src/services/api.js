import axios from 'axios';

const rawViteApiUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_API_URL
    : undefined;
const isViteProd =
  typeof import.meta !== 'undefined' && import.meta.env ? Boolean(import.meta.env.PROD) : false;

export function resolveApiBaseUrl(viteApiUrl = rawViteApiUrl, isProd = isViteProd) {
  const configuredApiUrl = typeof viteApiUrl === 'string' ? viteApiUrl.trim() : '';
  return configuredApiUrl || (isProd ? '/api' : 'http://localhost:5000/api');
}

const baseURL = resolveApiBaseUrl();

const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Attach JWT bearer token if present and let FormData set its own multipart boundary
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('joydeal_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (config.headers && typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

// Normalize API errors cleanly, preserving timeout and network metadata
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isTimeout =
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      (typeof error.message === 'string' && /timeout/i.test(error.message));
    const message =
      error.response?.data?.message ||
      error.message ||
      'Unable to reach the server. Please verify the backend is running.';
    const normalized = new Error(message);
    normalized.status = error.response?.status;
    normalized.code = error.response?.data?.code || error.code;
    normalized.isTimeout = Boolean(isTimeout);
    normalized.isNetworkError = !error.response;
    return Promise.reject(normalized);
  }
);

export function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export default api;
