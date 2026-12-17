import { DataSource } from 'typeorm';
import { loadEnv } from '../config/load-env';
import { buildDataSourceOptions } from './database.config';

/** Entry point for the TypeORM CLI only (see the `migration:*` scripts). */
export default new DataSource(buildDataSourceOptions(loadEnv()));
