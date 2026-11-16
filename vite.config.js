import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries(['index.html', 'unknown/index.html', 'philosophy/index.html', 'unknown/play/index.html'].map(path => [path, fileURLToPath(new URL(path, import.meta.url))]))
    }
  }
});
