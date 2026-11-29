// One database handle per process. PostgreSQL via DATABASE_URL in production; without it, an embedded
// Postgres engine (PGlite) persists to PGLITE_DIR so local development needs no database install.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { hosted } from '../access-policy';
import { env } from '../env';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const MIGRATIONS = path.join(process.cwd(), 'drizzle');
export const EVENT_ID = 'htd-2027';

const g = globalThis as unknown as { __htdDb?: Promise<Db> };

async function open(): Promise<Db> {
  const e = env();
  if (hosted() && (!e.DATABASE_URL || !e.APP_URL.startsWith('https://'))) throw new Error('Hosted mode requires PostgreSQL and an HTTPS APP_URL.');
  let db: Db;
  if (e.DATABASE_URL) {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: e.DATABASE_URL, max: hosted() ? 3 : 10, ...(hosted() && { ssl: { rejectUnauthorized: true } }) });
    db = drizzle(pool, { schema }) as unknown as Db;
    // Real PostgreSQL: migrations are applied explicitly with `npm run db:migrate`.
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const dir = e.PGLITE_DIR;
    if (!dir.startsWith('memory://')) mkdirSync(path.resolve(dir), { recursive: true });
    const client = new PGlite(dir.startsWith('memory://') ? dir : path.resolve(dir));
    const pdb = drizzle(client, { schema });
    await migrate(pdb, { migrationsFolder: MIGRATIONS });
    db = pdb as unknown as Db;
  }
  await ensureBase(db);
  // Optional bootstrap from the environment (see .env.example). Both are idempotent.
  const { bootstrapAdmin, seedFixtures } = await import('../seed');
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) await bootstrapAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  if (!hosted() && process.env.SEED_FIXTURES === '1' && process.env.FIXTURE_PASSWORD) await seedFixtures(db, process.env.FIXTURE_PASSWORD);
  return db;
}

/** Idempotent reference rows every environment needs (the event, its settings and tracks). No people. */
export async function ensureBase(db: Db) {
  await db.insert(schema.events).values({ id: EVENT_ID, slug: 'hack-the-darkhan-2027', name: 'HACK THE DARKHAN 2027' }).onConflictDoNothing();
  await db.insert(schema.eventSettings).values({ eventId: EVENT_ID }).onConflictDoNothing();
  await db
    .insert(schema.tracks)
    .values([
      { id: 'digital', eventId: EVENT_ID, name: 'Digital & AI', proposedSeats: 36, position: 1 },
      { id: 'engineering', eventId: EVENT_ID, name: 'Invention & Engineering', proposedSeats: 24, position: 2 },
      { id: 'open', eventId: EVENT_ID, name: 'Open Innovation', proposedSeats: 20, position: 3 },
    ])
    .onConflictDoNothing();
  await db.insert(schema.merchandiseInventory).values({ id: 'kit', eventId: EVENT_ID, name: 'Builder kit (T-shirt + badge)', total: 0 }).onConflictDoNothing();
}

export function getDb(): Promise<Db> {
  if (!g.__htdDb) {
    g.__htdDb = open().catch((err) => {
      g.__htdDb = undefined;
      throw err;
    });
  }
  return g.__htdDb;
}

export async function dbHealthy(): Promise<boolean> {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}

export { schema };
