// Runs in every Jest worker before any module is loaded. Forces the isolated
// test configuration even if the shell or .env says otherwise.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.SWAGGER_ENABLED = 'false';
process.env.CORS_ORIGINS = 'http://allowed.test';
