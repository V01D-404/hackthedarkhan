// Usage: node --import tsx scripts/test-release-bridge.cjs <7c2e804-checkout>
// Requires both portal builds and a fresh native PostgreSQL cluster on 127.0.0.1:55637.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { Pool } = require('pg');
const { readMigrationFiles } = require('drizzle-orm/migrator');

const eventId = 'darkhan-os-2027';
const db = new URL('postgres://fixture_release@127.0.0.1:55637/postgres');
assert.ok(process.env.HTD_QA_ONLY_PASSWORD);
db.password = process.env.HTD_QA_ONLY_PASSWORD;
const checkpoint = path.resolve(process.argv[2]);
const release = '7c2e80420ba1ea6ef875e8a33648f184f5877cd6';

function startBuild(dir, port, intake) {
  const env = { DATABASE_URL: db.href, NEXT_PUBLIC_HTD_2027: '1', NODE_ENV: 'production',
    HTD_ENROLLMENT: intake, NEXT_TELEMETRY_DISABLED: '1', APP_URL: 'http://127.0.0.1:' + port };
  for (const key of ['SystemRoot','TEMP','TMP','PATH','USERPROFILE','LOCALAPPDATA','APPDATA','ComSpec']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  for (const f of ['.env','.env.local','.env.production','.env.production.local']) assert.ok(!fs.existsSync(path.join(dir,f)));
  const p = spawn(process.execPath,[require.resolve('next/dist/bin/next',{paths:[dir]}),'start','--hostname','127.0.0.1','--port',String(port)],
    {cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  p.stderr.resume();
  const closed = once(p,'exit');
  const ready = new Promise((resolve,reject) => {
    p.stdout.on('data', b => { if (b.toString().includes('Ready')) resolve(); });
    closed.then(() => reject(Error('Build exited before becoming ready')));
    const timer = setTimeout(() => reject(Error('Build startup timed out')), 60000);
    timer.unref();
  });
  return {ready, stop: async () => { if (p.exitCode === null) p.kill(); await closed; }};
}

async function main() {
  assert.equal(execFileSync('git',['-C',checkpoint,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),release);
  assert.notEqual(checkpoint,process.cwd());
  assert.ok(!process.env.DATABASE_URL && !process.env.VERCEL && !process.env.HTD_HOSTED && !process.env.ADMIN_EMAIL && !process.env.SEED_FIXTURES);
  const pool = new Pool({connectionString:db.href});
  const c = await pool.connect();
  const children = [];
  try {
    const rows = async (sql,params) => (await c.query(sql,params)).rows;
    assert.equal((await rows("select count(*)::int n from pg_tables where schemaname='public'"))[0].n,0);
    const entries = readMigrationFiles({migrationsFolder:'drizzle'});
    assert.equal(entries.length,34);
    const apply = async entry => {
      await c.query('begin');
      try { for (const sql of entry.sql) await c.query(sql); await c.query('commit'); }
      catch (error) { await c.query('rollback'); throw error; }
    };
    for (const e of entries.slice(0,33)) await apply(e);
    await c.query("insert into users(id,email,password_hash) values ('qa-user','bridge@fixture.invalid','fixture')");
    await c.query("insert into os_applications(event_id,user_id,status,revision,answers,questions,policy_version,accepted_policy,queue_no,adult) values ($1,'qa-user','submitted',1,'{}','[]','QA','fixture',1,false)",[eventId]);
    const applicant = () => rows("select * from os_applications where user_id='qa-user'");
    const before = await applicant();
    // Exercise the guard even with an open synthetic form, phase and local-test environment.
    await c.query("update event_settings set lifecycle='REGISTRATION_OPEN' where event_id=$1",[eventId]);
    await c.query("insert into os_forms(event_id,open,revision,policy,policy_version,questions) values ($1,true,1,'fixture','QA','[]') on conflict(event_id) do update set open=true,revision=1,policy_version='QA'",[eventId]);
    children.push(startBuild(process.cwd(),34681,'local-test'),startBuild(checkpoint,34682,'closed'));
    await Promise.all(children.map(p => p.ready));
    async function health(port, expected) {
      const r = await fetch('http://127.0.0.1:'+port+'/api/health');
      assert.equal(r.status,expected);
      assert.equal((await r.json()).db,expected===200);
    }
    process.env.DATABASE_URL=db.href;
    process.env.HTD_ENROLLMENT='local-test';
    process.env.NEXT_PUBLIC_HTD_2027='1';
    const {capacitySummary,registrationStatus}=require('../src/server/mcp/data.ts');
    const {getDb}=require('../src/server/db/client.ts');
    const {submitApplication}=require('../src/server/os-enrollment.ts');
    async function checkBridge(cap) {
      await health(34681,200);
      const form=await fetch('http://127.0.0.1:34681/api/v2/events/'+eventId+'/enrollment');
      assert.equal(form.status,404);
      assert.equal(await registrationStatus(),'closed');
      const summary=await capacitySummary();
      assert.equal(summary.seats.total,cap);
      assert.equal(summary.seats.remaining,cap);
      const dbHandle=await getDb();
      await assert.rejects(dbHandle.transaction(tx=>submitApplication(tx,{id:'qa-user',founder:false,mfa:false,grants:[]},eventId,{})),{code:'enrollment_closed'});
      await assert.rejects(c.query('update event_settings set capacity=$1 where event_id=$2',[cap+1,eventId]),{code:'23514'});
      assert.deepEqual(await applicant(),before);
    }
    await checkBridge(150);
    await health(34682,503);
    await c.query('alter table event_settings rename constraint darkhan_capacity to qa_hidden_constraint');
    await health(34681,503);
    await c.query('alter table event_settings rename constraint qa_hidden_constraint to darkhan_capacity');
    await apply(entries[33]);
    await checkBridge(100);
    await health(34682,200);
    // Serve the already-running fallback after the strict release, with the same migrated database.
    await checkBridge(100);
    await c.query('alter table event_settings drop constraint darkhan_fixed_limits');
    await c.query('alter table event_settings add constraint darkhan_fixed_limits check (capacity >= 0)');
    await health(34681,503);
    console.log('PASS: compiled bridge 0032/0033, compiled release cutover and fallback, guarded capacities 150/100, closed intake, preserved applicant, missing and weakened constraints rejected.');
  } finally {
    await Promise.all(children.map(p => p.stop()));
    c.release(); await pool.end();
  }
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1)});
