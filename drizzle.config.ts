import { defineConfig } from 'drizzle-kit';

// Migrations are generated from src/server/db/schema-model.ts into ./drizzle (plain SQL, committed).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema-model.ts',
  out: './drizzle',
});
