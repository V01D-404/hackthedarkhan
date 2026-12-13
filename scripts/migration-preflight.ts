// Drizzle skips older timestamps. Reject a different lineage before letting it advance.
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { PoolClient } from 'pg';
import reference from './legacy-catalog.json';

export class MigrationMismatch extends Error {}

const legacy = ['workspace_sessions', 'team_join_requests', 'anonymous_event_intake'];

// No participant records or credentials. Include definitions, not just object names.
export async function legacyCatalog(db: PoolClient) {
  const { rows } = await db.query<{ name: string; definition: string }>(`
    with targets as (
      select oid, relname from pg_class where relnamespace = 'public'::regnamespace
        and relname = any($1::text[]) and relkind = 'r'
    )
    select c.relname as name, concat_ws(' ', 'column', a.attname, format_type(a.atttypid,a.atttypmod),
      a.attnotnull, pg_get_expr(d.adbin,d.adrelid)) as definition
      from pg_class c join pg_attribute a on a.attrelid=c.oid
      left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
      where a.attnum>0 and not a.attisdropped and (c.oid in (select oid from targets)
        or (c.oid=to_regclass('public.teams') and a.attname in ('recruiting','recruiting_skills')))
    union all select relname, 'constraint ' || pg_get_constraintdef(k.oid) from targets t
      join pg_constraint k on k.conrelid=t.oid where k.contype <> 'n'
    union all select relname, 'index ' || pg_get_indexdef(indexrelid) from targets
      join pg_index on indrelid=oid where indisvalid and indisready
  `, [legacy]);
  return rows.map(r => r.name + ' ' + r.definition).sort();
}

export async function preflight(db: PoolClient) {
  const expected = readMigrationFiles({ migrationsFolder: 'drizzle' });
  const exists = (await db.query("select to_regclass('drizzle.__drizzle_migrations') is not null as present")).rows[0].present;
  const applied = exists ? (await db.query('select hash, created_at from drizzle.__drizzle_migrations order by id')).rows : [];
  for (const [i, row] of applied.entries()) {
    if (!expected[i] || row.hash !== expected[i].hash || Number(row.created_at) !== expected[i].folderMillis) {
      throw new MigrationMismatch('Migration history differs at index ' + i + '. Stop and reconcile on a restored copy.');
    }
  }
  if (!applied.length && (await db.query("select to_regclass('public.users') is not null as present")).rows[0].present) {
    throw new MigrationMismatch('Existing users table without a migration journal.');
  }
  const catalog = await legacyCatalog(db);
  for (const [i, name] of legacy.entries()) {
    const matches = (s: string) => s.startsWith(name + ' ') || (i === 1 && s.startsWith('teams '));
    const actual = catalog.filter(matches);
    if (!actual.length && applied.length <= 9 + i) continue;
    if (JSON.stringify(actual) !== JSON.stringify(reference.filter(matches))) {
      throw new MigrationMismatch('Unexpected legacy schema for ' + name + '. Review columns, constraints and indexes.');
    }
  }
  const flags = await db.query(`
    select relname from pg_class c where relnamespace='public'::regnamespace and relname=any($1::text[])
    and (relkind <> 'r' or not relrowsecurity or exists (
      select from pg_policies where schemaname='public' and tablename=c.relname
        and (policyname <> 'htd_backend' or roles <> array['htd_runtime']::name[]
          or cmd <> 'ALL' or qual is distinct from 'true' or with_check is distinct from 'true'))
      or exists (select from information_schema.table_privileges where table_schema='public'
        and table_name=c.relname and grantee in ('PUBLIC','anon','authenticated','service_role')))`, [legacy]);
  if (flags.rowCount) throw new MigrationMismatch('Review legacy RLS policies and grants before migrating.');
  if (applied.length <= 12 && (await db.query("select to_regclass('public.organizations') is not null as present")).rows[0].present) {
    throw new MigrationMismatch('Unjournaled event infrastructure. Review the migration history.');
  }
  return { applied: applied.length, pending: expected.length - applied.length, legacyDefinitions: catalog.length };
}
