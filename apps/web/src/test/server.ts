import { setupServer } from 'msw/node';

/** Shared MSW server; tests add per-case handlers with `server.use(...)`. */
export const server = setupServer();

export const API_ORIGIN = 'http://api.test/api';
