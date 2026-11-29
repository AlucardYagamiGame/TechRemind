// `npm run db:seed -w apps/api`: loads data/seed.json into the database in DATABASE_URL (safe to run again).
import { loadConfig } from '../config/env.ts';
import { logError } from '../http/safe-error-log.ts';
import { createDb } from './client.ts';
import { runSeed } from './seed.ts';

const config = loadConfig();
if (!config.databaseUrl) {
  console.error('DATABASE_URL is not set (put it in the root .env).');
  process.exit(1);
}

const { pool, db } = createDb(config.databaseUrl);
try {
  await runSeed(db, config);
  console.log('Seed loaded.');
} catch (error) {
  logError('Seed failed', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
