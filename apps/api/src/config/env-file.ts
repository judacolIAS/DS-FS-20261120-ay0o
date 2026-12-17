import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const WORKSPACE_MARKER = 'pnpm-workspace.yaml';

/**
 * Finds the monorepo root by walking up from this file until the pnpm
 * workspace marker is found. It never depends on `process.cwd()`, so the same
 * `.env` is used whether the API is started from the repo root, `apps/api`,
 * `dist/` or a Jest worker, on Windows and Linux alike.
 */
export function findWorkspaceRoot(startDir: string = __dirname): string | undefined {
  let current = startDir;
  for (;;) {
    if (existsSync(join(current, WORKSPACE_MARKER))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return undefined;
    }
    current = parent;
  }
}

/**
 * Absolute path of the root `.env`, or `undefined` when there is no workspace
 * (e.g. a container image that only ships `dist/`); in that case configuration
 * comes exclusively from the process environment.
 */
export function resolveEnvFilePath(startDir: string = __dirname): string | undefined {
  const root = findWorkspaceRoot(startDir);
  return root === undefined ? undefined : join(root, '.env');
}
