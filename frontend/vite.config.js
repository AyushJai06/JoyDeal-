import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REACT_VENDOR_REGEX =
  /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|@remix-run[\\/]router|scheduler)[\\/]/;
const HTTP_VENDOR_REGEX = /[\\/]node_modules[\\/]axios[\\/]/;

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (REACT_VENDOR_REGEX.test(id)) return 'react-vendor';
          if (HTTP_VENDOR_REGEX.test(id)) return 'http-vendor';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
