import type { z } from 'zod';
import { ApiError, contratoErrorSchema, problemSchema } from './api-error';

const BASE_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 10_000;
const REQUEST_ID_HEADER = 'x-request-id';

type QueryValue = string | number | boolean | undefined;

export interface RequestOptions {
  /** Cancellation from the caller (TanStack Query passes its own). Aborts are re-thrown untouched. */
  signal?: AbortSignal;
  query?: Record<string, QueryValue>;
  /** Serialized as JSON. */
  body?: unknown;
  timeoutMs?: number;
  /** Extra request headers (e.g. Authorization, Idempotency-Key). */
  headers?: Record<string, string>;
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  const url = `${BASE_URL}/${path.replace(/^\/+/, '')}`;
  if (query === undefined) {
    return url;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return search === '' ? url : `${url}?${search}`;
}

async function toHttpError(response: Response): Promise<ApiError> {
  const requestId = response.headers.get(REQUEST_ID_HEADER) ?? undefined;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  const contrato = contratoErrorSchema.safeParse(body);
  if (contrato.success) {
    return new ApiError({
      kind: 'http',
      title: contrato.data.codigo,
      detail: contrato.data.mensaje,
      status: response.status,
      requestId,
      code: contrato.data.codigo,
      issues: contrato.data.campos.map((campo) => ({
        field: campo.campo,
        messages: [campo.mensaje],
      })),
    });
  }
  const problem = problemSchema.safeParse(body);
  if (problem.success) {
    return new ApiError({
      kind: 'http',
      title: problem.data.title,
      detail: problem.data.detail,
      status: response.status,
      requestId: problem.data.requestId ?? requestId,
      issues: problem.data.errors,
    });
  }
  return new ApiError({
    kind: 'http',
    title: response.statusText || 'Request failed',
    detail: `The server responded with status ${response.status}.`,
    status: response.status,
    requestId,
  });
}

/**
 * Typed fetch wrapper. With a `schema` the JSON response is validated at
 * runtime and typed; without one the body is ignored (use for 204 endpoints).
 * A 204/empty body is parsed as `undefined`, so a schema must allow it.
 * Failures are `ApiError`; caller cancellation surfaces as the original `AbortError`.
 */
export async function apiRequest(
  method: string,
  path: string,
  options?: RequestOptions,
): Promise<void>;
export async function apiRequest<T>(
  method: string,
  path: string,
  options: RequestOptions & { schema: z.ZodType<T> },
): Promise<T>;
export async function apiRequest<T>(
  method: string,
  path: string,
  options: RequestOptions & { schema?: z.ZodType<T> } = {},
): Promise<T | undefined> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const hasBody = options.body !== undefined;

  let response: Response;
  let payload: unknown;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      signal,
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(hasBody && { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
    if (!response.ok) {
      throw await toHttpError(response);
    }
    if (options.schema === undefined || response.status === 204) {
      payload = undefined;
    } else {
      payload = await response.json();
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (options.signal?.aborted) {
      throw error;
    }
    if (timeout.aborted) {
      throw new ApiError({
        kind: 'timeout',
        title: 'Request timed out',
        detail: 'The server took too long to respond.',
      });
    }
    if (error instanceof SyntaxError) {
      throw new ApiError({
        kind: 'invalid-response',
        title: 'Invalid response',
        detail: 'The server returned a response that is not valid JSON.',
      });
    }
    throw new ApiError({
      kind: 'network',
      title: 'Network error',
      detail: 'The server could not be reached.',
    });
  }

  if (options.schema === undefined) {
    return undefined;
  }
  const parsed = options.schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError({
      kind: 'invalid-response',
      title: 'Unexpected response',
      detail: 'The server response did not match the expected format.',
      status: response.status,
      requestId: response.headers.get(REQUEST_ID_HEADER) ?? undefined,
    });
  }
  return parsed.data;
}

export function apiGet<T>(
  path: string,
  schema: z.ZodType<T>,
  options?: Omit<RequestOptions, 'body'>,
): Promise<T> {
  return apiRequest('GET', path, { ...options, schema });
}
