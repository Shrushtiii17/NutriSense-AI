/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  test: {
    // Vitest configuration — runs in jsdom so DOM APIs are available
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: [
      // Pre-existing plain-script test files that use console.log instead of
      // describe/it — Vitest cannot parse them as test suites.
      'src/services/__tests__/**',
      'src/ocr/__tests__/**',
      'node_modules/**',
    ],
    coverage: {
      provider: 'v8',
      include: ['src/ocr/**'],
      exclude: ['src/ocr/*.test.ts', 'src/ocr/__tests__/**'],
    },
  },
});
