import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/ (set by the deploy workflow).
  base: process.env.BASE_PATH ?? '/',
  // MapLibre alone is ~1 MB minified; it is one cacheable file, so the default warning is noise.
  build: { chunkSizeWarningLimit: 1600 },
});
