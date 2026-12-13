// Reproduce the documented 0008 journal with already-installed 0009–0011 objects.
// Only a disposable empty local PostgreSQL server is accepted.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { preflight, MigrationMismatch } from './migration-preflight';

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/postgres');
  const pool = new Pool({connectionString: process.env.DATABASE_URL});
  const db = await pool.connect();
  try {
    assert.equal((await db.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
    const files = readMigrationFiles({ migrationsFolder: 'drizzle' });
    // Roles are cluster-wide: tolerate a disposable cluster that already ran another suite.
    await db.query(`do $$ declare r text; begin
        foreach r in array array['anon','authenticated','service_role','htd_runtime'] loop
          if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if;
        end loop; end $$;
      create schema storage; create table storage.buckets(id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
      create schema drizzle; create table drizzle.__drizzle_migrations(id serial primary key, hash text not null, created_at bigint)`);
    for (const [i, file] of files.slice(0,12).entries()) {
      for (const stmt of file.sql) await db.query(stmt);
      if (i < 9) await db.query('insert into drizzle.__drizzle_migrations(hash,created_at) values ($1,$2)', [file.hash, file.folderMillis]);
    }
    await db.query(`insert into events(id,slug,name) values ('htd-2027','legacy','Legacy');
      insert into event_settings(event_id,lifecycle) values ('htd-2027','INTERNAL_TESTING');
      insert into users(id,email,password_hash) values ('fixture','user@htd.test','invalid');
      insert into tracks(id,event_id,name,proposed_seats) values ('digital','htd-2027','Digital',12);
      insert into anonymous_event_intake(code_hash,track_id,team_size,skills) values (repeat('a',64),'digital',3,'["code"]')`);
    const snapshot = async () => (await db.query('select * from anonymous_event_intake cross join users')).rows;
    const before = await snapshot();
    assert.equal((await preflight(db)).applied, 9);
    for (const change of [
      "update drizzle.__drizzle_migrations set hash='unknown' where id=6",
      'alter table workspace_sessions alter column host drop not null',
      'alter table team_join_requests disable row level security',
      'grant select on anonymous_event_intake to anon',
    ]) {
      await db.query('begin');
      await db.query(change);
      await assert.rejects(preflight(db), MigrationMismatch);
      await db.query('rollback');
    }
    for (let i=0; i<2; i++) {
      await migrate(drizzle(db), { migrationsFolder: 'drizzle' });
      await db.query(readFileSync('ops/supabase-private.sql','utf8'));
      assert.equal((await preflight(db)).pending, 0);
      assert.deepEqual(await snapshot(), before);
    }
    const tables = await db.query(`select tablename from pg_tables where schemaname='public'
      and (not rowsecurity or not has_table_privilege('htd_runtime',format('public.%I',tablename),'SELECT')
        or has_table_privilege('anon',format('public.%I',tablename),'SELECT,INSERT,UPDATE,DELETE')
        or has_table_privilege('authenticated',format('public.%I',tablename),'SELECT,INSERT,UPDATE,DELETE'))`);
    assert.deepEqual(tables.rows, []);
    await db.query('set role htd_runtime');
    assert.equal((await snapshot()).length,1);
    await assert.rejects(db.query('delete from os_audit where false'), {code:'42501'});
    await db.query('reset role');
    assert.equal((await db.query("select public from storage.buckets where id='project-evidence'")).rows[0].public, false);
    assert.equal((await db.query("select lifecycle from event_settings where event_id='darkhan-os-2027'")).rows[0].lifecycle,'CONCEPT');
    console.log('Legacy journal, incompatible schema rejection, replay, user and receipt retention, grants and RLS passed.');
  } finally {
    db.release();
    await pool.end();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
