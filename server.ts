/**
 * server.ts
 *
 * Standalone backend server for NutriSense AI.
 * Keeps GEMINI_API_KEY secure on the server side.
 *
 * Usage:
 *   node --loader ts-node/esm server.ts
 *   or npx tsx server.ts
 */

import 'dotenv/config';
import http from 'http';
import { handleNlpRequest } from './src/server/nlpMiddleware';

const PORT = Number(process.env.PORT) || 3001;

const server = http.createServer((req, res) => {
  handleNlpRequest(req, res);
});

server.listen(PORT, () => {
  console.log(`[NutriSense AI Backend] Running on http://localhost:${PORT}`);
  console.log(`[NutriSense AI Backend] Gemini API key configured: ${Boolean(process.env.GEMINI_API_KEY)}`);
});
