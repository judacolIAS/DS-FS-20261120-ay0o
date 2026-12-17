import { z } from 'zod';

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'invalid-response';

export interface ApiFieldIssue {
  field: string;
  messages: string[];
}

/** Contract of the order endpoints: `{codigo, mensaje, campos[]}` (spec section 4.2). */
export const contratoErrorSchema = z.object({
  codigo: z.string(),
  mensaje: z.string(),
  campos: z.array(z.object({ campo: z.string(), mensaje: z.string() })).default([]),
});

/** Backend error contract: RFC 9457-style `application/problem+json`. */
export const problemSchema = z.object({
  title: z.string(),
  status: z.number(),
  detail: z.string(),
  requestId: z.string().optional(),
  errors: z.array(z.object({ field: z.string(), messages: z.array(z.string()) })).optional(),
});

interface ApiErrorInit {
  kind: ApiErrorKind;
  title: string;
  detail: string;
  status?: number;
  requestId?: string;
  issues?: ApiFieldIssue[];
  /** Machine-readable business code of the order endpoints (e.g. CUPO_INSUFICIENTE). */
  code?: string;
}

/** Every failure of the API client is normalized to this type. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly title: string;
  readonly status: number | undefined;
  readonly requestId: string | undefined;
  readonly issues: ApiFieldIssue[];
  readonly code: string | undefined;

  constructor(init: ApiErrorInit) {
    super(init.detail);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.title = init.title;
    this.status = init.status;
    this.requestId = init.requestId;
    this.issues = init.issues ?? [];
    this.code = init.code;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
