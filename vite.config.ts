/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import 'dotenv/config';
import { handleNlpRequest } from './src/server/nlpMiddleware';

function nlpApiPlugin(): Plugin {
  return {
    name: 'nutrisense-nlp-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        handleNlpRequest(req, res, next);
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load environment variables server-side (including non-VITE_ variables like GEMINI_API_KEY)
  const env = loadEnv(mode, process.cwd(), '');
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }
  if (env.GEMINI_MODEL && !process.env.GEMINI_MODEL) {
    process.env.GEMINI_MODEL = env.GEMINI_MODEL;
  }

  return {
    plugins: [react(), nlpApiPlugin()],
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
  };
});
