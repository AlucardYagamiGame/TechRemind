import { defineConfig } from 'drizzle-kit';

// Used only to generate migrations (`npm run db:generate -w apps/api`), which needs no database.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
