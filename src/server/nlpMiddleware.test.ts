/**
 * src/server/nlpMiddleware.test.ts
 *
 * Tests for the backend HTTP request listener/middleware.
 */

import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'events';
import { handleNlpRequest } from './nlpMiddleware';

function createMockReqRes(options: {
  url?: string;
  method?: string;
  body?: string;
}) {
  const req = new EventEmitter() as any;
  req.url = options.url || '/api/nlp/recognize-ingredients';
  req.method = options.method || 'POST';

  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    writeHead: vi.fn((code: number, headers?: Record<string, string>) => {
      res.statusCode = code;
      if (headers) Object.assign(res.headers, headers);
    }),
    end: vi.fn((data?: string) => {
      if (data) res.body = data;
    }),
  } as any;

  // Simulate streaming data and end
  setTimeout(() => {
    if (options.body) {
      req.emit('data', Buffer.from(options.body));
    }
    req.emit('end');
  }, 5);

  return { req, res };
}

describe('Backend NLP HTTP Middleware', () => {
  it('handles OPTIONS preflight requests with CORS headers', async () => {
    const { req, res } = createMockReqRes({
      url: '/api/nlp/recognize-ingredients',
      method: 'OPTIONS',
    });

    await new Promise<void>((resolve) => {
      res.end = vi.fn(() => resolve());
      handleNlpRequest(req, res);
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['Access-Control-Allow-Origin']).toBe('*');
    expect(res.headers['Access-Control-Allow-Methods']).toContain('POST');
  });

  it('rejects non-POST HTTP methods with 405 Method Not Allowed', async () => {
    const { req, res } = createMockReqRes({
      url: '/api/nlp/recognize-ingredients',
      method: 'GET',
    });

    await new Promise<void>((resolve) => {
      res.end = vi.fn((data?: string) => {
        if (data) res.body = data;
        resolve();
      });
      handleNlpRequest(req, res);
    });

    expect(res.statusCode).toBe(405);
    const parsed = JSON.parse(res.body);
    expect(parsed.error).toContain('Method not allowed');
  });

  it('delegates unmatched routes to next() or returns 404', () => {
    const nextFn = vi.fn();
    const { req, res } = createMockReqRes({
      url: '/api/other-route',
      method: 'GET',
    });

    handleNlpRequest(req, res, nextFn);
    expect(nextFn).toHaveBeenCalled();
  });

  it('processes a valid POST request and returns recognized ingredients', async () => {
    const { req, res } = createMockReqRes({
      url: '/api/nlp/recognize-ingredients',
      method: 'POST',
      body: JSON.stringify({ rawText: 'Sugar, Salt, INS 621' }),
    });

    await new Promise<void>((resolve) => {
      const originalEnd = res.end;
      res.end = vi.fn((data?: string) => {
        if (data) res.body = data;
        originalEnd(data);
        resolve();
      });
      handleNlpRequest(req, res);
    });

    expect(res.statusCode).toBe(200);
    const parsed = JSON.parse(res.body);
    expect(parsed.success).toBe(true);
    expect(Array.isArray(parsed.ingredients)).toBe(true);
    expect(parsed.ingredients.length).toBeGreaterThan(0);
  });
});
