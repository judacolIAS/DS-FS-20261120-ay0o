import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { findWorkspaceRoot, resolveEnvFilePath } from './env-file';

describe('resolveEnvFilePath', () => {
  const originalCwd = process.cwd();
  afterEach(() => process.chdir(originalCwd));

  it('resolves the workspace root .env as an absolute path', () => {
    const root = findWorkspaceRoot();
    expect(root).toBeDefined();
    expect(existsSync(join(root as string, 'pnpm-workspace.yaml'))).toBe(true);
    const path = resolveEnvFilePath();
    expect(path).toBe(join(root as string, '.env'));
    expect(isAbsolute(path as string)).toBe(true);
  });

  it('does not depend on the current working directory', () => {
    const expected = resolveEnvFilePath();
    process.chdir(resolve(__dirname, '..'));
    expect(resolveEnvFilePath()).toBe(expected);
  });

  it('returns undefined when no workspace exists above the start directory', () => {
    const root = resolve('/');
    expect(findWorkspaceRoot(root)).toBeUndefined();
    expect(resolveEnvFilePath(root)).toBeUndefined();
  });
});
