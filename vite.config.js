import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

export default defineConfig({
  define: {
    __UNKNOWN_BUILD_AVAILABLE__: JSON.stringify(existsSync(fileURLToPath(new URL('public/games/unknown/index.html', import.meta.url))))
  },
  build: {
    rollupOptions: {
      input: Object.fromEntries(['index.html', 'unknown/index.html', 'philosophy/index.html', 'unknown/play/index.html', 'lighknot/index.html', 'flipside/index.html', 'flipside/play/index.html'].map(path => [path, fileURLToPath(new URL(path, import.meta.url))]))
    }
  }
});
