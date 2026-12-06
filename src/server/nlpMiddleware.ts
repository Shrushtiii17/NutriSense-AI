/**
 * src/server/nlpMiddleware.ts
 *
 * Backend HTTP request listener / middleware for AI-powered NLP recognition.
 * Compatible with Node.js http.createServer and Vite's dev server middleware.
 */

import type { IncomingMessage, ServerResponse } from 'http';
import { recognizeIngredientsWithGemini } from './geminiNlpService';

export function handleNlpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next?: () => void
): void {
  const url = req.url?.split('?')[0];

  // Match /api/nlp/recognize-ingredients or /api/recognize-ingredients
  if (
    url !== '/api/nlp/recognize-ingredients' &&
    url !== '/api/recognize-ingredients'
  ) {
    if (next) return next();
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed. Use POST.' }));
    return;
  }

  const processPayload = async (rawBody: string | any) => {
    try {
      let rawText = '';
      if (typeof rawBody === 'string' && rawBody.trim()) {
        const parsed = JSON.parse(rawBody);
        rawText = parsed.rawText || parsed.text || '';
      } else if (rawBody && typeof rawBody === 'object') {
        rawText = rawBody.rawText || rawBody.text || '';
      }

      const result = await recognizeIngredientsWithGemini(rawText);

      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ success: true, ...result }));
    } catch (err: any) {
      res.writeHead(500, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(
        JSON.stringify({
          success: false,
          error: err?.message || 'Internal server error during NLP recognition',
        })
      );
    }
  };

  // If body was already parsed by an upstream middleware
  if ((req as any).body !== undefined) {
    processPayload((req as any).body);
    return;
  }

  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });

  req.on('end', () => {
    processPayload(body);
  });
}
