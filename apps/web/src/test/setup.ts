import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

const unhandled: string[] = [];

// Requests without an explicit handler never reach the network: the request is
// errored AND the owning test fails, even if the app code swallows the error.
// (MSW 3 renamed `onUnhandledRequest` to `onUnhandledFrame`.)
beforeAll(() =>
  server.listen({
    async onUnhandledFrame({ frame, defaults }) {
      unhandled.push(await frame.getUnhandledMessage());
      defaults.error();
    },
  }),
);

afterEach(() => {
  cleanup();
  server.resetHandlers();
  if (unhandled.length > 0) {
    throw new Error(`Unmocked network request(s) during test:\n${unhandled.splice(0).join('\n')}`);
  }
});

afterAll(() => server.close());
