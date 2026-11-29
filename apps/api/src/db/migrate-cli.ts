// `npm run db:migrate -w apps/api`: applies the migrations to the database in DATABASE_URL.
import { loadConfig } from '../config/env.ts';
import { logError } from '../http/safe-error-log.ts';
import { createDb } from './client.ts';
import { runMigrations } from './migrate.ts';

const config = loadConfig();
if (!config.databaseUrl) {
  console.error('DATABASE_URL is not set (put it in the root .env).');
  process.exit(1);
}

const { pool, db } = createDb(config.databaseUrl);
try {
  await runMigrations(db);
  console.log('Migrations applied.');
} catch (error) {
  logError('Migration failed', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
