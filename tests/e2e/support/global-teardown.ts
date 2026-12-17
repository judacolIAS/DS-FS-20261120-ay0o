import { dropE2eDatabase } from '../../../apps/api/test/support/e2e-database';
import { E2E_DATABASE_URL } from './environment';

export default async function globalTeardown(): Promise<void> {
  await dropE2eDatabase(E2E_DATABASE_URL);
}
