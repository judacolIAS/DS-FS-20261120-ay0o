import { config as loadDotenv } from 'dotenv';
import { type Env, validateEnv } from './env.validation';
import { resolveEnvFilePath } from './env-file';

/**
 * Loads the root `.env` (process variables win over file values) and returns
 * validated configuration. For code that runs outside Nest's DI container,
 * such as the TypeORM CLI and Jest global setup.
 */
export function loadEnv(): Env {
  const path = resolveEnvFilePath();
  if (path !== undefined) {
    loadDotenv({ path, quiet: true });
  }
  return validateEnv(process.env);
}
