import Joi from 'joi';

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error', 'silent'] as const;

export type NodeEnv = (typeof NODE_ENVS)[number];
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Validated, typed environment. The only place `process.env` shapes are defined. */
export interface Env {
  NODE_ENV: NodeEnv;
  API_PORT: number;
  CORS_ORIGINS: string[];
  SWAGGER_ENABLED: boolean;
  LOG_LEVEL: LogLevel;
  DATABASE_URL?: string;
  TEST_DATABASE_URL?: string;
  DB_POOL_MAX: number;
  DB_SSL: boolean;
  /** HS256 key used to verify (and, in tools, sign) leader tokens. Never logged or returned. */
  JWT_SECRET: string;
}

const postgresUrl = Joi.string().uri({ scheme: ['postgres', 'postgresql'] });

const corsOrigins = Joi.string()
  .allow('')
  .default(() => [])
  .custom((value: string, helpers) => {
    const origins = value
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
    for (const origin of origins) {
      if (!isExactHttpOrigin(origin)) {
        return helpers.message({
          custom:
            '"CORS_ORIGINS" must be a comma separated list of exact http(s) origins (no wildcard, path or trailing slash)',
        });
      }
    }
    return origins;
  }, 'comma separated origins');

const envSchema = Joi.object<Env>({
  NODE_ENV: Joi.string()
    .valid(...NODE_ENVS)
    .default('development'),
  API_PORT: Joi.number().port().default(3000),
  CORS_ORIGINS: corsOrigins,
  SWAGGER_ENABLED: Joi.boolean().default(false),
  LOG_LEVEL: Joi.string()
    .valid(...LOG_LEVELS)
    .default('info'),
  DATABASE_URL: postgresUrl.when('NODE_ENV', { is: 'test', otherwise: Joi.required() }),
  TEST_DATABASE_URL: postgresUrl.when('NODE_ENV', { is: 'test', then: Joi.required() }),
  DB_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),
  DB_SSL: Joi.boolean().default(false),
  JWT_SECRET: Joi.string().min(32).required(),
});

function isExactHttpOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

/**
 * Tests may only ever touch a database whose name ends in `_test` and that is
 * not the development database. Error messages never include connection URLs.
 */
function assertSafeTestDatabase(env: Env): void {
  if (env.NODE_ENV !== 'test' || env.TEST_DATABASE_URL === undefined) {
    return;
  }
  const testName = databaseName(env.TEST_DATABASE_URL);
  if (!testName.endsWith('_test')) {
    throw new Error(
      `Invalid environment configuration: TEST_DATABASE_URL must point to a database whose name ends with "_test" (got "${testName}")`,
    );
  }
  if (env.DATABASE_URL !== undefined && env.DATABASE_URL === env.TEST_DATABASE_URL) {
    throw new Error(
      'Invalid environment configuration: TEST_DATABASE_URL must differ from DATABASE_URL',
    );
  }
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.validate(raw, { abortEarly: false, stripUnknown: true });
  if (result.error) {
    throw new Error(
      `Invalid environment configuration: ${result.error.details.map((detail) => detail.message).join('; ')}`,
    );
  }
  assertSafeTestDatabase(result.value);
  return result.value;
}

/** Swagger is a development tool: it is never exposed in test or production. */
export function isSwaggerEnabled(env: Pick<Env, 'NODE_ENV' | 'SWAGGER_ENABLED'>): boolean {
  return env.NODE_ENV === 'development' && env.SWAGGER_ENABLED;
}
