// One database handle per process. PostgreSQL via DATABASE_URL in production; without it, an embedded
// Postgres engine (PGlite) persists to PGLITE_DIR so local development needs no database install.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { DARKHAN, portal } from '@/lib/darkhan';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { hosted } from '../access-policy';
import { env } from '../env';
import { assertPreviewDatabase, verifiedPostgres } from './connection';
import * as schema from './schema-model';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const MIGRATIONS = path.join(process.cwd(), 'drizzle');
export const EVENT_ID = 'htd-2027';
export const DEFAULT_ORGANIZATION_ID = 'hack-the-darkhan';

const g = globalThis as unknown as { __htdDb?: Promise<Db> };

async function open(): Promise<Db> {
  const e = env();
  if (hosted() && (!e.DATABASE_URL || !e.APP_URL.startsWith('https://'))) throw new Error('Hosted mode requires PostgreSQL and an HTTPS APP_URL.');
  let db: Db;
  if (e.DATABASE_URL) {
    if (process.env.VERCEL_ENV === 'preview') assertPreviewDatabase(e.DATABASE_URL, process.env.HTD_PREVIEW_DATABASE_REF);
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { Pool } = await import('pg');
    // Serverless: few connections per instance (the Supabase transaction pooler multiplexes them), short idle,
    // and TLS that is always verified. Supabase's pooler chains to Supabase's own root CA, which Node does not
    // trust by default — supply it as DATABASE_CA_CERT (PEM, or base64 of the PEM) instead of disabling checks.
    const pool = new Pool({
      ...(hosted() ? verifiedPostgres(e.DATABASE_URL) : { connectionString: e.DATABASE_URL }),
      max: hosted() ? 2 : 10,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
    });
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
  if (!hosted() && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) await bootstrapAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  if (!hosted() && process.env.SEED_FIXTURES === '1' && process.env.FIXTURE_PASSWORD) await seedFixtures(db, process.env.FIXTURE_PASSWORD);
  return db;
}

/** Idempotent reference rows every environment needs (the event, its settings and tracks). No people. */
export async function ensureBase(db: Db) {
  await db.insert(schema.organizations).values({ id: DEFAULT_ORGANIZATION_ID, slug: DEFAULT_ORGANIZATION_ID, name: 'HACK THE DARKHAN' }).onConflictDoNothing();
  await db.insert(schema.events).values({ id: EVENT_ID, organizationId: DEFAULT_ORGANIZATION_ID, slug: 'hack-the-darkhan-2027', name: 'HACK THE DARKHAN 2027' }).onConflictDoNothing();
  await db.insert(schema.eventSettings).values({ eventId: EVENT_ID }).onConflictDoNothing();
  await db
    .insert(schema.tracks)
    .values([
      { id: 'digital', eventId: EVENT_ID, name: 'Digital & AI', proposedSeats: 36, position: 1 },
      { id: 'engineering', eventId: EVENT_ID, name: 'Invention & Engineering', proposedSeats: 24, position: 2 },
      { id: 'open', eventId: EVENT_ID, name: 'Open Innovation', proposedSeats: 20, position: 3 },
    ])
    .onConflictDoNothing();
  await db
    .insert(schema.merchandiseInventory)
    .values([
      { id: 'kit', eventId: EVENT_ID, name: 'Builder kit (T-shirt + badge)', total: 0 },
      { id: 'sticker', eventId: EVENT_ID, name: 'Sticker sheet', total: 0 },
      { id: 'cap', eventId: EVENT_ID, name: 'Cap', total: 0 },
      { id: 'tote', eventId: EVENT_ID, name: 'Tote bag', total: 0 },
    ])
    .onConflictDoNothing();
  await db.update(schema.tracks).set({ nameEn: sql`name` }).where(sql`name_en = ''`);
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
  return (await dbDiagnosis()).ok;
}

/** Health with a coarse, non-secret failure category (config | tls | auth | timeout | schema | unreachable). */
export async function dbDiagnosis(): Promise<{ ok: boolean; reason?: string }> {
  try {
    const db = await getDb();
    await db.execute(sql`select public_signup_approved, event_applications_approved from event_settings limit 1`);
    if (portal) {
      // Verify the release's read surface and seed without touching any private records.
      // Match the validated checks from 0022/0025 or 0033 against the actual row.
      const legacyCheck = "CHECK (((event_id <> 'darkhan-os-2027'::text) OR (capacity = 150)))";
      const fixedCheck = "CHECK (((event_id <> 'darkhan-os-2027'::text) OR ((capacity = %s) AND ((max_team_size >= 1) AND (max_team_size <= 4)) AND ((school_limit >= 1) AND (school_limit <= 8)) AND ((team_limit >= 1) AND (team_limit <= 40)))))";
      const result = await db.execute(sql`
        select team_limit, os_schools.key, os_mcp_tokens.expires_at, os_applications.school_key,
          os_projects.category, os_rounds.stage, os_tickets.checked_out_at from event_settings
        left join os_schools on false
        left join os_mcp_tokens on false
        left join os_applications on false
        left join os_projects on false
        left join os_rounds on false
        left join os_tickets on false
        left join os_oauth_clients on false
        where event_settings.event_id = ${DARKHAN}
          and exists (select 1 from pg_catalog.pg_constraint c
            where c.conrelid = 'public.event_settings'::regclass and c.conname = 'darkhan_fixed_limits'
              and c.convalidated and pg_get_constraintdef(c.oid) = format(${fixedCheck}::text, capacity))
          and (
            (capacity = 150 and exists (select 1 from pg_catalog.pg_constraint c
              where c.conrelid = 'public.event_settings'::regclass and c.conname = 'darkhan_capacity'
                and c.convalidated and pg_get_constraintdef(c.oid) = ${legacyCheck}))
            or (capacity = 100 and venue_confirmed and venue_name = 'Дархан-Уул аймгийн ЕБС-ийн 31 дүгээр сургууль'
              and not exists (select 1 from pg_catalog.pg_constraint c
                where c.conrelid = 'public.event_settings'::regclass and c.conname = 'darkhan_capacity'))
          )
          and max_team_size between 1 and 4
          and team_limit between 1 and 40 and school_limit between 1 and 8
        limit 1`);
      if (!(result as { rows: unknown[] }).rows.length) return { ok: false, reason: 'schema' };
    }
    return { ok: true };
  } catch (err) {
    const cause = err instanceof Error ? err.cause : null;
    const code = (cause as { code?: string })?.code ?? (err as { code?: string })?.code;
    const m = `${code ?? ''} ${err instanceof Error ? err.message : ''}`.toLowerCase();
    const reason = m.includes('hosted mode requires') || m.includes('invalid environment') ? 'config'
      : /certificate|self.signed|tls|ssl/.test(m) ? 'tls'
      : /28p01|28000|42501|password|authentication/.test(m) ? 'auth'
      : /timeout|timed out|etimedout/.test(m) ? 'timeout'
      : /42p01|42703|does not exist/.test(m) ? 'schema'
      : 'unreachable';
    console.error('[health] database', reason);
    return { ok: false, reason };
  }
}

export { schema };
