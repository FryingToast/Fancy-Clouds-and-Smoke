import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so asset URLs work both locally and under a GitHub Pages repo subpath
  base: './Fancy-Clouds-and-Smoke/',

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