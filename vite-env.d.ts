import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Fancy-Clouds-and-Smoke/',

  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
  },

  server: {
    port: 5173,
    open: true,
  },
});