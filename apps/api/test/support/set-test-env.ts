import { randomBytes } from 'node:crypto';
// Runs in every Jest worker before any module is loaded. Forces the isolated
// test configuration even if the shell or .env says otherwise.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.SWAGGER_ENABLED = 'false';
process.env.CORS_ORIGINS = 'http://allowed.test';
// Per-process random key: tokens signed in tests are verified by the same process; nothing is committed.
process.env.JWT_SECRET = randomBytes(32).toString('hex');
