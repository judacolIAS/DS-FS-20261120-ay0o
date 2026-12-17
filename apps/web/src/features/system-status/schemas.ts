import { z } from 'zod';

/** GET /api/health/live */
export const livenessSchema = z.object({ status: z.literal('ok') });

/** GET /api/health/ready (200). A 503 arrives as problem+json and becomes an ApiError. */
export const readinessSchema = z.object({
  status: z.literal('ok'),
  info: z.record(z.string(), z.object({ status: z.string() })),
});
