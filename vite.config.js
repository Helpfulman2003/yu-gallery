import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    open: false,
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/uploads': 'http://127.0.0.1:3000',
    },
  },
});
