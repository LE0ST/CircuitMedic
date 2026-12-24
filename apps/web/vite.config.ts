/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'circuitmedic-production',
      apply: 'build',
      config: () => ({
        define: {
          'import.meta.env.VITE_API_MODE': JSON.stringify('api'),
          'import.meta.env.VITE_API_BASE_URL': JSON.stringify(''),
        },
      }),
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'api-build.txt', source: 'same-origin-v1' });
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
    css: true,
  },
});
