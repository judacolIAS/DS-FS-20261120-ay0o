import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { getRequestId, requestContextMiddleware } from './request-context.middleware';

function run(incomingId?: string) {
  const headers = new Map<string, string>();
  const req = {
    method: 'GET',
    originalUrl: '/api/x?token=secret',
    header: (name: string) => (name.toLowerCase() === 'x-request-id' ? incomingId : undefined),
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200,
    setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
  }) as unknown as Response;
  const next = jest.fn();
  requestContextMiddleware()(req, res, next);
  return { res, next };
}

describe('requestContextMiddleware', () => {
  it('generates a UUID when the client sends none', () => {
    const { res, next } = run();
    expect(getRequestId(res)).toMatch(/^[0-9a-f-]{36}$/);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('propagates a well-formed client id', () => {
    expect(getRequestId(run('abc-123_X.y').res)).toBe('abc-123_X.y');
  });

  it.each(['bad id with spaces', 'a'.repeat(129), 'line\nbreak', '<script>'])(
    'replaces unsafe id %j',
    (id) => {
      const requestId = getRequestId(run(id).res);
      expect(requestId).not.toBe(id);
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    },
  );
});
