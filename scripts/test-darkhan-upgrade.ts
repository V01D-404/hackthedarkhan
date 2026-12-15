// Disposable, empty local PostgreSQL only. Upgrades a synthetic 0024 database with existing V2 rows to the
// latest journal and checks that no row is lost, the fixed limits apply and replay is idempotent.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { readMigrationFiles } from 'drizzle-orm/migrator';

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/postgres');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  const old = mkdtempSync(join(tmpdir(), 'htd-0024-'));
  try {
    cpSync('drizzle', old, { recursive: true });
    const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8'));
    journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= 24);
    writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
    rmSync(join(old, '0025_darkhan_event_rules.sql'));
    await migrate(drizzle(pool), { migrationsFolder: old });
  } finally {
    rmSync(old, { recursive: true, force: true });
  }
  assert.equal((await pool.query('select count(*) from drizzle.__drizzle_migrations')).rows[0].count, '25');
  // Synthetic pre-existing V2 data: one adult application already accepted before the rule existed.
  await pool.query(`insert into users(id,email,password_hash,email_verified_at) values
    ('u1','u1@htd.test','x',now()),('u2','u2@htd.test','x',now()),('u3','u3@htd.test','x',now())`);
  await pool.query(`insert into os_applications(event_id,user_id,status,revision,answers,questions,policy_version,accepted_policy,queue_no,adult,verified_at)
    values ('darkhan-os-2027','u1','accepted',1,'{"school":"Жишээ"}','[]','T','x',1,true,now()),
           ('darkhan-os-2027','u2','submitted',1,'{"school":" жишээ "}','[]','T','x',2,false,null)`);
  await pool.query(`insert into os_teams(id,event_id,name,recruiting,captain_id) values ('t1','darkhan-os-2027','Баг',true,'u1')`);
  await pool.query(`insert into os_team_members(event_id,team_id,user_id) values ('darkhan-os-2027','t1','u1')`);
  const before = (await pool.query(`select school_limit from event_settings where event_id='darkhan-os-2027'`)).rows[0];
  assert.equal(before.school_limit, null);

  for (let i = 0; i < 2; i++) await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  assert.equal((await pool.query('select count(*) from drizzle.__drizzle_migrations')).rows[0].count, String(readMigrationFiles({ migrationsFolder: 'drizzle' }).length));
  const after = (await pool.query(`select school_limit, team_limit, capacity, venue_confirmed from event_settings where event_id='darkhan-os-2027'`)).rows[0];
  assert.deepEqual(after, { school_limit: 8, team_limit: 40, capacity: 100, venue_confirmed: true });
  const apps = (await pool.query(`select user_id, status, adult, school_key from os_applications order by user_id`)).rows;
  assert.deepEqual(apps, [
    { user_id: 'u1', status: 'accepted', adult: true, school_key: 'жишээ' },
    { user_id: 'u2', status: 'submitted', adult: false, school_key: 'жишээ' },
  ]);
  assert.equal((await pool.query('select count(*) from os_team_members')).rows[0].count, '1');
  // The legacy adult row is kept for owner review, but no new adult admission is possible.
  await assert.rejects(pool.query(`update os_applications set status='accepted', verified_at=now(), adult=true where user_id='u2'`), /darkhan_minor_builder/);
  const rls = (await pool.query(`select relname, relrowsecurity from pg_class where relname in ('os_schools','os_mcp_tokens') order by relname`)).rows;
  assert.deepEqual(rls, [
    { relname: 'os_mcp_tokens', relrowsecurity: true },
    { relname: 'os_schools', relrowsecurity: true },
  ]);
  await pool.end();
  console.log('0024 → 0025 upgrade with existing rows, idempotent replay, retained data, RLS on new tables passed');
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
