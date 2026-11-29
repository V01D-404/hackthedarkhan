// Database CLI for a real PostgreSQL server (DATABASE_URL). With the embedded dev database the server
// migrates and seeds itself on start, so these commands are only needed for production-like setups.
//   npm run db:migrate            apply ./drizzle migrations
//   npm run db:admin              create the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD
//   npm run db:seed               load FICTIONAL fixtures (needs FIXTURE_PASSWORD; refused once registration opened)
import path from 'node:path';

async function main() {
  const cmd = process.argv[2];
  const migrationUrl = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!(cmd === 'migrate' ? migrationUrl : process.env.DATABASE_URL)) throw new Error('DATABASE_URL is required for the db CLI (the embedded dev database is managed by the server itself).');
  if (cmd === 'migrate') {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: migrationUrl });
    await migrate(drizzle(pool), { migrationsFolder: path.join(process.cwd(), 'drizzle') });
    await pool.end();
    console.log('Migrations applied.');
    return;
  }
  const { getDb } = await import('../src/server/db/client');
  const { bootstrapAdmin, seedFixtures } = await import('../src/server/seed');
  const db = await getDb();
  if (cmd === 'admin') {
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD.');
    console.log((await bootstrapAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)) ? 'Administrator created.' : 'An administrator already exists — nothing changed.');
  } else if (cmd === 'seed') {
    if (!process.env.FIXTURE_PASSWORD) throw new Error('Set FIXTURE_PASSWORD.');
    console.log((await seedFixtures(db, process.env.FIXTURE_PASSWORD)) ? 'Fictional fixtures loaded.' : 'Fixtures already present — nothing changed.');
  } else throw new Error('Usage: tsx scripts/db.ts migrate | admin | seed');
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
