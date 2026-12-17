import { isSwaggerEnabled, validateEnv as validateRaw } from './env.validation';

const JWT_SECRET = 'spec-only-secret-with-at-least-32-chars';
const validateEnv = (raw: Record<string, unknown>) => validateRaw({ JWT_SECRET, ...raw });

const DEV_URL = 'postgresql://u:p@localhost:5432/assessment';
const TEST_URL = 'postgresql://u:p@localhost:5433/assessment_test';

describe('validateEnv', () => {
  it('applies defaults and coerces types', () => {
    const env = validateEnv({ DATABASE_URL: DEV_URL, API_PORT: '4000', DB_SSL: 'true' });
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 4000,
      DB_SSL: true,
      DB_POOL_MAX: 10,
      SWAGGER_ENABLED: false,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: [],
    });
  });

  it('strips unrelated process variables', () => {
    const env = validateEnv({ DATABASE_URL: DEV_URL, PATH: '/usr/bin' });
    expect(env).not.toHaveProperty('PATH');
  });

  it('parses a comma separated CORS origin list', () => {
    const env = validateEnv({
      DATABASE_URL: DEV_URL,
      CORS_ORIGINS: 'http://localhost:5173, https://app.example.com',
    });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it.each(['*', 'http://localhost:5173/', 'localhost:5173', 'ftp://example.com'])(
    'rejects invalid CORS origin %s',
    (origin) => {
      expect(() => validateEnv({ DATABASE_URL: DEV_URL, CORS_ORIGINS: origin })).toThrow(
        /CORS_ORIGINS/,
      );
    },
  );

  it('requires DATABASE_URL outside of test', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('reports every problem at once without echoing secrets', () => {
    const act = () =>
      validateEnv({ DATABASE_URL: 'mysql://u:topsecret@h/db', API_PORT: '70000', LOG_LEVEL: 'x' });
    expect(act).toThrow(/API_PORT/);
    expect(act).toThrow(/LOG_LEVEL/);
    expect(act).toThrow(/DATABASE_URL/);
    expect(act).not.toThrow(/topsecret/);
  });

  describe('test environment safety', () => {
    it('requires TEST_DATABASE_URL and does not need DATABASE_URL', () => {
      expect(() => validateEnv({ NODE_ENV: 'test' })).toThrow(/TEST_DATABASE_URL/);
      expect(validateEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: TEST_URL }).NODE_ENV).toBe('test');
    });

    it('rejects a test database whose name does not end in _test', () => {
      expect(() =>
        validateEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: DEV_URL, DATABASE_URL: DEV_URL }),
      ).toThrow(/_test/);
    });
  });
});

describe('isSwaggerEnabled', () => {
  it.each([
    ['development', true, true],
    ['development', false, false],
    ['test', true, false],
    ['production', true, false],
  ] as const)('NODE_ENV=%s SWAGGER_ENABLED=%s -> %s', (NODE_ENV, SWAGGER_ENABLED, expected) => {
    expect(isSwaggerEnabled({ NODE_ENV, SWAGGER_ENABLED })).toBe(expected);
  });
});
