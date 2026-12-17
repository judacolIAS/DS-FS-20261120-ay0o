import { http, HttpResponse, delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { API_ORIGIN, server } from '@/test/server';
import { ApiError } from './api-error';
import { apiGet, apiRequest } from './client';

const item = z.object({ id: z.number(), name: z.string() });

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the promise to reject');
}

describe('apiGet / apiRequest', () => {
  it('returns schema-validated JSON', async () => {
    server.use(http.get(`${API_ORIGIN}/items/1`, () => HttpResponse.json({ id: 1, name: 'a' })));
    await expect(apiGet('/items/1', item)).resolves.toEqual({ id: 1, name: 'a' });
  });

  it('serializes query params and skips undefined values', async () => {
    let seen = '';
    server.use(
      http.get(`${API_ORIGIN}/items`, ({ request }) => {
        seen = new URL(request.url).search;
        return HttpResponse.json([]);
      }),
    );
    await apiGet('/items', z.array(item), { query: { page: 2, q: 'x y', skip: undefined } });
    expect(seen).toBe('?page=2&q=x+y');
  });

  it('sends a JSON body with a content type', async () => {
    let received: { type: string | null; body: unknown } | undefined;
    server.use(
      http.post(`${API_ORIGIN}/items`, async ({ request }) => {
        received = { type: request.headers.get('content-type'), body: await request.json() };
        return HttpResponse.json({ id: 2, name: 'b' }, { status: 201 });
      }),
    );
    const created = await apiRequest('POST', '/items', { body: { name: 'b' }, schema: item });
    expect(created).toEqual({ id: 2, name: 'b' });
    expect(received).toEqual({ type: 'application/json', body: { name: 'b' } });
  });

  describe('204 No Content', () => {
    it('resolves to undefined without a schema', async () => {
      server.use(
        http.delete(`${API_ORIGIN}/items/1`, () => new HttpResponse(null, { status: 204 })),
      );
      await expect(apiRequest('DELETE', '/items/1')).resolves.toBeUndefined();
    });

    it('is parsed as undefined when a schema allows it', async () => {
      server.use(
        http.delete(`${API_ORIGIN}/items/1`, () => new HttpResponse(null, { status: 204 })),
      );
      await expect(
        apiRequest('DELETE', '/items/1', { schema: z.undefined() }),
      ).resolves.toBeUndefined();
    });

    it('is an invalid response when a schema requires data', async () => {
      server.use(http.get(`${API_ORIGIN}/items/1`, () => new HttpResponse(null, { status: 204 })));
      const error = await catchError(apiGet('/items/1', item));
      expect(error).toMatchObject({ name: 'ApiError', kind: 'invalid-response' });
    });
  });

  describe('error normalization', () => {
    it('maps problem+json to ApiError with requestId and field issues', async () => {
      server.use(
        http.post(`${API_ORIGIN}/items`, () =>
          HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Bad Request',
              status: 400,
              detail: 'Request validation failed.',
              instance: '/api/items',
              requestId: 'req-1',
              errors: [{ field: 'name', messages: ['name must be longer'] }],
            },
            { status: 400, headers: { 'content-type': 'application/problem+json' } },
          ),
        ),
      );
      const error = await catchError(apiRequest('POST', '/items', { body: {}, schema: item }));
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        kind: 'http',
        status: 400,
        title: 'Bad Request',
        message: 'Request validation failed.',
        requestId: 'req-1',
        issues: [{ field: 'name', messages: ['name must be longer'] }],
      });
    });

    it('falls back to the status and x-request-id header for non-problem bodies', async () => {
      server.use(
        http.get(`${API_ORIGIN}/boom`, () =>
          HttpResponse.text('<html>Bad Gateway</html>', {
            status: 502,
            headers: { 'x-request-id': 'req-9' },
          }),
        ),
      );
      const error = await catchError(apiGet('/boom', item));
      expect(error).toMatchObject({ kind: 'http', status: 502, requestId: 'req-9' });
      expect((error as ApiError).message).toBe('The server responded with status 502.');
    });

    it('maps connection failures to a network error', async () => {
      server.use(http.get(`${API_ORIGIN}/down`, () => HttpResponse.error()));
      const error = await catchError(apiGet('/down', item));
      expect(error).toMatchObject({ kind: 'network' });
    });

    it('maps a non-JSON success body to invalid-response', async () => {
      server.use(http.get(`${API_ORIGIN}/html`, () => HttpResponse.text('not json')));
      const error = await catchError(apiGet('/html', item));
      expect(error).toMatchObject({ kind: 'invalid-response' });
    });

    it('rejects a response that does not match the schema', async () => {
      server.use(http.get(`${API_ORIGIN}/items/1`, () => HttpResponse.json({ id: 'one' })));
      const error = await catchError(apiGet('/items/1', item));
      expect(error).toMatchObject({ kind: 'invalid-response', status: 200 });
    });
  });

  describe('cancellation and timeout', () => {
    it('re-throws the original AbortError when the caller aborts', async () => {
      server.use(
        http.get(`${API_ORIGIN}/slow`, async () => {
          await delay('infinite');
          return HttpResponse.json({});
        }),
      );
      const controller = new AbortController();
      const pending = catchError(apiGet('/slow', item, { signal: controller.signal }));
      controller.abort();
      const error = await pending;
      expect(error).not.toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ name: 'AbortError' });
    });

    it('does not send the request when already aborted', async () => {
      let called = false;
      server.use(
        http.get(`${API_ORIGIN}/never`, () => {
          called = true;
          return HttpResponse.json({});
        }),
      );
      const controller = new AbortController();
      controller.abort();
      const error = await catchError(apiGet('/never', item, { signal: controller.signal }));
      expect(error).toMatchObject({ name: 'AbortError' });
      expect(called).toBe(false);
    });

    it('maps a timeout to ApiError(kind=timeout)', async () => {
      server.use(
        http.get(`${API_ORIGIN}/slow`, async () => {
          await delay('infinite');
          return HttpResponse.json({});
        }),
      );
      const error = await catchError(apiGet('/slow', item, { timeoutMs: 50 }));
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ kind: 'timeout' });
    });
  });
});
