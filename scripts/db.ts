// Database CLI for a real PostgreSQL server (DATABASE_URL). With the embedded dev database the server
// migrates and seeds itself on start, so these commands are only needed for production-like setups.
//   npm run db:migrate            apply ./drizzle migrations
//   npm run db:admin              create the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD
//   npm run db:seed               load FICTIONAL fixtures (needs FIXTURE_PASSWORD; refused once registration opened)
import path from 'node:path';
import { MigrationMismatch, preflight } from './migration-preflight';
import { readFile } from 'node:fs/promises';

async function main() {
  const cmd = process.argv[2];
  const schemaOperation = cmd === 'preflight' || cmd === 'migrate' || cmd === 'permissions';
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  if (!(schemaOperation ? migrationUrl : process.env.DATABASE_URL)) throw new Error(schemaOperation ? 'DATABASE_MIGRATION_URL is required.' : 'DATABASE_URL is required for the db CLI.');
  if (schemaOperation) {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const { Pool } = await import('pg');
    if (migrationUrl === process.env.DATABASE_URL) throw new Error('Use separate credentials for migrations and application runtime.');
    const { verifiedPostgres } = await import('../src/server/db/connection');
    const pool = new Pool({ ...verifiedPostgres(migrationUrl!), connectionTimeoutMillis: 8_000 });
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const status = await preflight(client);
        await client.query('COMMIT');
        console.log('Journal and legacy catalog checked.', status);
        if (cmd === 'preflight') return;
        if (cmd === 'migrate') {
          await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), 'drizzle') });
          if ((await preflight(client)).pending) throw new MigrationMismatch('Migration journal is incomplete.');
        } else {
          if (status.pending) throw new MigrationMismatch('Apply pending migrations before granting runtime access.');
          await client.query('BEGIN;\n' + await readFile(path.join(process.cwd(), 'ops', 'supabase-private.sql'), 'utf8') + '\nCOMMIT;');
        }
      } finally {
        client.release(true);
      }
    } catch (error) {
      if (error instanceof MigrationMismatch) throw error;
      const cause = (error as { code?: string; cause?: { code?: string } }).cause;
      const code = cause?.code ?? (error as { code?: string }).code;
      throw new Error(`Database schema operation failed${code && /^[A-Z0-9_]{3,60}$/.test(code) ? ` (${code})` : ''}.`);
    } finally {
      await pool.end();
    }
    console.log(cmd === 'migrate' ? 'Migrations applied.' : 'Application table permissions applied.');
    return;
  }
  const { getDb } = await import('../src/server/db/client');
  const { bootstrapAdmin, seedFixtures } = await import('../src/server/seed');
  const db = await getDb();
  if (cmd === 'founder-invite' || cmd === 'founder-grant') {
    const { founderAccount } = await import('../src/server/founders');
    await founderAccount(cmd, (process.argv[3] ?? '').trim().toLowerCase());
    console.log(cmd === 'founder-invite' ? 'Founder activation email accepted by the provider.' : 'Founder privileges verified.');
  } else if (cmd === 'admin') {
    const { hosted } = await import('../src/server/access-policy');
    if (hosted()) throw new Error('Use the verified founder invitation and grant commands in hosted mode.');
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD.');
    console.log((await bootstrapAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)) ? 'Administrator created.' : 'An administrator already exists — nothing changed.');
  } else if (cmd === 'seed') {
    if (!process.env.FIXTURE_PASSWORD) throw new Error('Set FIXTURE_PASSWORD.');
    console.log((await seedFixtures(db, process.env.FIXTURE_PASSWORD)) ? 'Fictional fixtures loaded.' : 'Fixtures already present — nothing changed.');
  } else throw new Error('Usage: tsx scripts/db.ts migrate | permissions | admin | seed | founder-invite | founder-grant');
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
