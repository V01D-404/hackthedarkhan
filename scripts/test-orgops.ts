// Org ops regression (package `orgops`): task board, sponsor logos, admin/organizer separation, upgrade of
// existing checklist/logo rows. Disposable local PostgreSQL database `htd_orgops` only; synthetic fixtures only.
// DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_orgops HTD_ENROLLMENT=local-test node --import tsx scripts/test-orgops.ts
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id } from '../src/lib/darkhan';
import { compareTasks, isOverdue, orgopsInput, viewTasks, type BoardTask } from '../src/lib/orgops';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import type { Actor } from '../src/server/os-access';
import { can } from '../src/server/os-access';
import { rolesFor } from '../src/server/darkhan-access';
import { listTasks, myTasks, taskOperation, taskStaff } from '../src/server/darkhan-tasks';
import {
  logoOperation,
  logoQueue,
  mayPreview,
  normalizeLogo,
  ownLogos,
  publicLogos,
  readLimited,
  storeLogo,
  svgIsSafe,
} from '../src/server/darkhan-sponsors';
import { operate } from '../src/server/darkhan-operations';
import { desk } from '../src/server/darkhan-view';
import { changeGrant } from '../src/server/os-management';
import { staffInvite } from '../src/server/darkhan-staff';
import { createRound, transitionRound } from '../src/server/os-judging';

const URL_EXPECTED = 'postgres://agent@127.0.0.1:55583/htd_orgops';
let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log('ok', passed, name);
};
const status = (code: number) => (e: unknown) => (e as { status?: number }).status === code;
const dbRule = (re: RegExp) => (e: unknown) => {
  const err = e as { message?: string; cause?: { message?: string } };
  return re.test(String(err.cause?.message ?? '') + ' ' + String(err.message ?? ''));
};

/** A migrations folder holding only the journal entries up to and including `last` (legacy upgrade check). */
function partialMigrations(last: string) {
  const dir = mkdtempSync(path.join(tmpdir(), 'htd-orgops-'));
  mkdirSync(path.join(dir, 'meta'));
  const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'));
  const cut = journal.entries.findIndex((e: { tag: string }) => e.tag === last);
  assert(cut > 0, 'journal entry ' + last);
  journal.entries = journal.entries.slice(0, cut + 1);
  writeFileSync(path.join(dir, 'meta', '_journal.json'), JSON.stringify(journal));
  for (const f of readdirSync('drizzle')) if (f.endsWith('.sql')) cpSync(path.join('drizzle', f), path.join(dir, f));
  return dir;
}

async function main() {
  assert.equal(process.env.DATABASE_URL, URL_EXPECTED, 'this script only runs against its own disposable database');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  const migration = drizzle(pool);

  // ---- 1. Upgrade: rows written by the earlier checklist/logo code survive 0029 unchanged in meaning.
  await migrate(migration, { migrationsFolder: partialMigrations('0028_judging_stage') });
  const legacyPng = await sharp({ create: { width: 40, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
  await pool.query(`insert into os_checklist(id,event_id,title,done) values
    ('00000000-0000-4000-8000-000000000001',$1,'Туршилт хуучин ажил',false),
    ('00000000-0000-4000-8000-000000000002',$1,'Туршилт дууссан ажил',true)`, [id]);
  const legacyLogo = (asset: string, approved: boolean, position: number) =>
    pool.query('insert into os_logos(event_id,asset,details,image) values ($1,$2,$3,$4)', [
      id,
      asset,
      JSON.stringify({ action: 'logo', asset, alt: 'Туршилт түнш', position, link: '', approved }),
      legacyPng,
    ]);
  await legacyLogo('legacy-approved.png', true, 3);
  await legacyLogo('legacy-hidden.png', false, 0);
  await migrate(migration, { migrationsFolder: 'drizzle' });
  await migrate(migration, { migrationsFolder: 'drizzle' });
  const upgraded = (await pool.query('select id,title,done,priority,assignee_id,deleted_at,description from os_checklist order by id')).rows;
  assert.deepEqual(
    upgraded.map((r) => [r.title, r.done, r.priority, r.assignee_id, r.deleted_at, r.description]),
    [
      ['Туршилт хуучин ажил', false, 4, null, null, ''],
      ['Туршилт дууссан ажил', true, 4, null, null, ''],
    ],
  );
  const logosAfter = (await pool.query('select asset,status,position from os_logos order by asset')).rows;
  assert.deepEqual(logosAfter, [
    { asset: 'legacy-approved.png', status: 'approved', position: 3 },
    { asset: 'legacy-hidden.png', status: 'pending', position: 0 },
  ]);
  const rls = (
    await pool.query(
      "select relname, relrowsecurity from pg_class where relname in ('os_checklist','os_logos') order by relname",
    )
  ).rows;
  assert(rls.every((r) => r.relrowsecurity), 'RLS stays enabled');
  await assert.rejects(pool.query("update os_checklist set priority = 7 where id = '00000000-0000-4000-8000-000000000001'"));
  await assert.rejects(pool.query("update os_logos set status = 'live' where asset = 'legacy-hidden.png'"));
  await assert.rejects(pool.query("update os_logos set status = 'rejected', reason = '' where asset = 'legacy-hidden.png'"));
  ok('0029 upgrade keeps legacy checklist and logos, adds constraints, RLS intact, replay is a no-op');
  await pool.end();

  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const names = ['Туршилт Эзэн', 'Туршилт Зохион', 'Туршилт Админ', 'Туршилт Хоёрлол', 'Туршилт Сайн дурын', 'Туршилт Шүүгч', 'Туршилт Түнш', 'Туршилт Түнш хоёр', 'Туршилт Сурагч', 'Туршилт Зохион хоёр'];
  const users = await db
    .insert(s.users)
    .values(
      names.map((_, i) => ({
        email: 'orgops' + i + '@fixture.test',
        passwordHash: 'fixture',
        emailVerifiedAt: new Date(),
        totpEnabledAt: new Date(),
      })),
    )
    .returning();
  await db.insert(s.userProfiles).values(users.map((u, i) => ({ userId: u.id, displayName: names[i] })));
  const actor = (i: number, adminApproved = false): Actor => ({ id: users[i].id, founder: i === 0, mfa: true, grants: [], adminApproved });
  const owner = actor(0);
  const organizer = actor(1);
  const adminOnly = actor(2, true);
  const adminOrg = actor(3, true);
  const volunteer = actor(4);
  const judge = actor(5);
  const sponsor = actor(6);
  const sponsor2 = actor(7);
  const student = actor(8);
  const organizer2 = actor(9);
  const grant = async (a: Actor, ...roles: ('organizer' | 'admin' | 'volunteer' | 'judge' | 'sponsor' | 'participant')[]) => {
    // Admin grants are organization-scoped (scoped_grant_role_ck); the rest are event grants.
    for (const role of roles)
      await db
        .insert(s.scopedRoleGrants)
        .values(role === 'admin' ? { userId: a.id, organizationId: 'hack-the-darkhan', role } : { userId: a.id, eventId: id, role });
    a.grants = await db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, a.id));
  };
  await grant(organizer, 'organizer');
  await grant(organizer2, 'organizer');
  await grant(adminOnly, 'admin');
  await grant(adminOrg, 'admin', 'organizer');
  await grant(volunteer, 'volunteer');
  await grant(judge, 'judge');
  await grant(sponsor, 'sponsor');
  await grant(sponsor2, 'sponsor');
  await grant(student, 'participant');
  const scope = { organizationId: 'hack-the-darkhan', eventId: id };

  // ---- 2. Admin vs organizer separation.
  assert.deepEqual(await run((tx) => rolesFor(tx, adminOnly)), ['admin']);
  assert((await run((tx) => rolesFor(tx, organizer))).includes('org'));
  assert(!(await run((tx) => rolesFor(tx, organizer))).includes('admin'));
  assert.deepEqual((await run((tx) => rolesFor(tx, adminOrg))).filter((r) => r === 'org' || r === 'admin'), ['org', 'admin']);
  for (const p of ['event.manage', 'enrollment.manage', 'judging.manage', 'live.manage', 'mentor.manage'] as const) {
    assert(!can(adminOnly, p, scope), 'admin alone: ' + p);
    assert(can(organizer, p, scope), 'organizer: ' + p);
    assert(can(adminOrg, p, scope), 'admin + organizer: ' + p);
  }
  assert(can(adminOnly, 'role.manage', scope) && !can(organizer, 'role.manage', scope));
  // An admin who is not on the allow-list is not an admin at all.
  assert(!can({ ...adminOnly, adminApproved: false }, 'role.manage', scope));
  await assert.rejects(run((tx) => desk(tx, adminOnly, 'org')), status(403));
  await assert.rejects(run((tx) => operate(tx, adminOnly, { action: 'notice', text: 'Туршилт' })), status(403));
  await assert.rejects(run((tx) => operate(tx, adminOnly, { action: 'school', name: 'Туршилт сургууль' })), status(403));
  await assert.rejects(run((tx) => operate(tx, adminOnly, { action: 'task', title: 'Админы ажил' })), status(403));
  await assert.rejects(
    run((tx) => taskOperation(tx, adminOnly, { op: 'task-create', title: 'Админы ажил', description: '', assigneeId: null, priority: 4, due: null })),
    status(403),
  );
  await assert.rejects(run((tx) => logoOperation(tx, adminOnly, { op: 'logo-move', asset: 'legacy-approved.png', direction: 'up' })), status(403));
  const criteria = [20, 25, 15, 25, 15].map((weight, i) => ({ key: 'c' + i, label: 'Шалгуур ' + i, weight }));
  await assert.rejects(
    run((tx) => createRound(tx, adminOnly, id, { name: 'Туршилт', stage: 'expo', minimumJudges: 3, criteria } as Parameters<typeof createRound>[3])),
    status(403),
  );
  // Organizers cannot publish results or grant roles.
  const anyRound = crypto.randomUUID();
  await assert.rejects(
    run((tx) => transitionRound(tx, organizer, id, { roundId: anyRound, state: 'published', publicationApproved: true } as Parameters<typeof transitionRound>[3])),
    status(403),
  );
  // The admin passes the permission check and only then meets the missing round.
  await assert.rejects(
    run((tx) => transitionRound(tx, adminOnly, id, { roundId: anyRound, state: 'published', publicationApproved: true } as Parameters<typeof transitionRound>[3])),
    status(404),
  );
  const roleInput = { scope: { kind: 'event' as const, id }, userId: student.id, role: 'judge' as const };
  await assert.rejects(run((tx) => changeGrant(tx, organizer, roleInput, 'grant')), status(403));
  await assert.rejects(run((tx) => staffInvite(tx, organizer, { action: 'issue', role: 'judge' })), status(403));
  assert.equal((await run((tx) => changeGrant(tx, adminOnly, roleInput, 'grant'))).changed, true);
  assert.equal((await run((tx) => changeGrant(tx, adminOnly, roleInput, 'revoke'))).changed, true);
  // Admin desk is role management only: no partner briefings or other operations data.
  const adminDesk = await run((tx) => desk(tx, adminOnly, 'admin'));
  assert(!('briefings' in adminDesk) && !('tasks' in adminDesk) && !('logos' in adminDesk));
  ok('admin space = roles + publication; organizer space = operations; both enforced server-side');

  // ---- 3. Tasks: create / edit / complete / reopen / delete, permissions, assignee visibility.
  const create = (a: Actor, extra: Partial<Extract<Parameters<typeof taskOperation>[2], { op: 'task-create' }>> = {}) =>
    run((tx) =>
      taskOperation(tx, a, { op: 'task-create', title: 'Туршилт ажил', description: '', assigneeId: null, priority: 4, due: null, ...extra }),
    );
  for (const outsider of [student, sponsor, volunteer, judge]) await assert.rejects(create(outsider), status(403));
  const staff = await run((tx) => taskStaff(tx, organizer));
  for (const a of [organizer, volunteer, judge, adminOrg, organizer2]) assert(staff.some((p) => p.id === a.id), 'staff ' + a.id);
  for (const a of [student, sponsor, adminOnly]) assert(!staff.some((p) => p.id === a.id), 'not staff ' + a.id);
  assert(staff.every((p) => Object.keys(p).sort().join() === 'id,name'), 'names only');
  await assert.rejects(create(organizer, { assigneeId: student.id }), status(400));
  await assert.rejects(create(organizer, { assigneeId: sponsor.id }), status(400));
  const now = Date.now();
  const iso = (ms: number) => new Date(ms + 8 * 3600_000).toISOString();
  const day = (ms: number) => iso(ms).slice(0, 10);
  const t1 = await create(organizer, { title: 'Ширээ бэлдэх', priority: 2, assigneeId: volunteer.id, due: { date: day(now - 2 * 86400_000), time: '09:00' } });
  const t2 = await create(organizer, { title: 'Шүүгчийн маршрут', priority: 1, assigneeId: judge.id, due: { date: day(now + 2 * 86400_000) } });
  const t3 = await create(organizer, { title: 'Самбар шалгах', priority: 1, description: 'Тайзны самбар' });
  const t4 = await create(adminOrg, { title: 'Ус бэлдэх', priority: 1, assigneeId: organizer.id, due: { date: day(now + 86400_000), time: '08:30' } });
  const t5 = await create(owner, { title: 'Устгах ажил', priority: 3 });
  await assert.rejects(
    run((tx) => taskOperation(tx, volunteer, { op: 'task-update', id: t1, title: 'Хакердсан', description: '', assigneeId: null, priority: 1, due: null })),
    status(403),
  );
  await assert.rejects(run((tx) => taskOperation(tx, volunteer, { op: 'task-delete', id: t1 })), status(403));
  await assert.rejects(run((tx) => taskOperation(tx, judge, { op: 'task-complete', id: t1, done: true })), status(403));
  // The assignee sees and completes only their own task.
  const mineV = await run((tx) => myTasks(tx, volunteer));
  assert.deepEqual(mineV.map((t) => t.id), [t1]);
  assert.deepEqual((await run((tx) => myTasks(tx, judge))).map((t) => t.id), [t2]);
  assert.equal((await run((tx) => myTasks(tx, student))).length, 0);
  await run((tx) => taskOperation(tx, volunteer, { op: 'task-complete', id: t1, done: true }));
  let board = await run((tx) => listTasks(tx));
  const done1 = board.find((t) => t.id === t1)!;
  assert(done1.done && done1.completedBy === 'Туршилт Сайн дурын' && done1.completedAt);
  await run((tx) => taskOperation(tx, organizer, { op: 'task-complete', id: t1, done: false }));
  board = await run((tx) => listTasks(tx));
  assert.deepEqual(
    (({ done, completedBy, completedAt }) => ({ done, completedBy, completedAt }))(board.find((t) => t.id === t1)!),
    { done: false, completedBy: null, completedAt: null },
  );
  await run((tx) =>
    taskOperation(tx, organizer, { op: 'task-update', id: t3, title: 'Самбар, дуу шалгах', description: 'Тайз', assigneeId: organizer2.id, priority: 2, due: null }),
  );
  await run((tx) => taskOperation(tx, organizer, { op: 'task-delete', id: t5 }));
  await assert.rejects(run((tx) => taskOperation(tx, organizer, { op: 'task-delete', id: t5 })), status(404));
  await assert.rejects(run((tx) => taskOperation(tx, organizer, { op: 'task-complete', id: t5, done: true })), status(404));
  const [deleted] = await db.select().from(s.osChecklist).where(eq(s.osChecklist.id, t5));
  assert(deleted.deletedAt && deleted.deletedBy === organizer.id, 'soft delete keeps the row');
  const audit = await db.select({ action: s.osAudit.action }).from(s.osAudit).where(eq(s.osAudit.subject, t5));
  assert.deepEqual(audit.map((a) => a.action).sort(), ['task_created', 'task_deleted']);
  // The earlier `task` / `toggle` portal operations land on the same board with who/when.
  await run((tx) => operate(tx, organizer, { action: 'task', title: 'Хуучин маягтаар' }));
  const legacyId = '00000000-0000-4000-8000-000000000001';
  await run((tx) => operate(tx, organizer, { action: 'toggle', id: legacyId, done: true }));
  board = await run((tx) => listTasks(tx));
  assert(board.some((t) => t.title === 'Хуучин маягтаар' && t.priority === 4));
  assert.equal(board.find((t) => t.id === legacyId)!.completedBy, 'Туршилт Зохион');
  assert(!board.some((t) => t.id === t5), 'deleted task is not listed');
  // Zod: bad priority, bad date, over-long title, unknown fields.
  for (const bad of [
    { op: 'task-create', title: 'x', priority: 5 },
    { op: 'task-create', title: 'x', due: { date: '2027-13-40' } },
    { op: 'task-create', title: 'x', due: { date: '2027-03-13', time: '25:00' } },
    { op: 'task-create', title: 'x'.repeat(121) },
    { op: 'task-create', title: 'x', owner: 'me' },
    { op: 'logo-review', asset: 'a.png', decision: 'rejected', reason: '' },
  ])
    assert(!orgopsInput.safeParse(bad).success, JSON.stringify(bad));
  ok('task CRUD, soft delete + audit, completion who/when, reopen, assignee scope, non-staff denied');

  // ---- 4. Views and ordering (pure logic and the stored board agree).
  const nowDate = new Date(now);
  board = await run((tx) => listTasks(tx));
  const all = viewTasks(board, 'all', organizer.id, nowDate).map((t) => t.title);
  // P1 tasks first, due soonest first, undated last; then P2 (overdue before undated), then P4.
  assert.deepEqual(all.slice(0, 4), ['Ус бэлдэх', 'Шүүгчийн маршрут', 'Ширээ бэлдэх', 'Самбар, дуу шалгах']);
  assert.deepEqual(viewTasks(board, 'overdue', organizer.id, nowDate).map((t) => t.id), [t1]);
  assert.deepEqual(viewTasks(board, 'mine', organizer.id, nowDate).map((t) => t.id), [t4]);
  // Done: most recently completed first; legacy rows without a completion time last.
  assert.deepEqual(viewTasks(board, 'done', organizer.id, nowDate).map((t) => t.id), [legacyId, '00000000-0000-4000-8000-000000000002']);
  const base: BoardTask = { id: 'b', title: 'b', description: '', priority: 3, done: false, dueAt: null, dueTime: false, assignee: null, completedBy: null, completedAt: null, createdAt: '2026-01-01T00:00:00.000Z' };
  assert(compareTasks({ ...base, priority: 1 }, { ...base, priority: 2, dueAt: '2000-01-01T00:00:00Z' }) < 0, 'priority before due');
  assert(compareTasks({ ...base, dueAt: '2027-01-02T00:00:00Z' }, { ...base, dueAt: null }) < 0, 'dated before undated');
  assert(compareTasks({ ...base, done: true }, base) > 0, 'open before done');
  assert(isOverdue({ done: false, dueAt: new Date(now - 1000).toISOString() }, nowDate));
  assert(!isOverdue({ done: true, dueAt: new Date(now - 1000).toISOString() }, nowDate));
  assert(!isOverdue({ done: false, dueAt: null }, nowDate));
  // Date-only due dates mean the end of that Ulaanbaatar day.
  const todayOnly = await create(organizer, { title: 'Өнөөдөр', due: { date: day(now) } });
  board = await run((tx) => listTasks(tx));
  assert(!isOverdue(board.find((t) => t.id === todayOnly)!, nowDate));
  assert.equal(board.find((t) => t.id === todayOnly)!.dueAt, new Date(day(now) + 'T23:59:00+08:00').toISOString());
  ok('Mine / All / Overdue / Done views; priority then due ordering; date-only due at end of UB day');

  // ---- 5. Logo upload validation.
  const png = await sharp({ create: { width: 300, height: 120, channels: 4, background: '#ff6a00' } }).png().toBuffer();
  const webp = await sharp({ create: { width: 200, height: 100, channels: 3, background: 'green' } }).webp().toBuffer();
  const svg = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="200" height="80" viewBox="0 0 200 80"><rect width="200" height="80" fill="#123456"/><circle cx="40" cy="40" r="30" fill="url(#g)"/><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs></svg>';
  const isPngOut = (b: Buffer) => b.subarray(1, 4).toString('latin1') === 'PNG';
  assert(isPngOut(await normalizeLogo(png, 'image/png')));
  assert(isPngOut(await normalizeLogo(webp, 'image/webp')));
  const raster = await normalizeLogo(Buffer.from(svg), 'image/svg+xml');
  assert(isPngOut(raster) && !raster.toString('latin1').includes('<svg'), 'SVG is rasterised, never stored as markup');
  const refused = async (input: Buffer, type: string, code: number) => assert.rejects(normalizeLogo(input, type), status(code), type + ' ' + code);
  await refused(png, 'image/gif', 415);
  await refused(png, 'image/jpeg', 415);
  await refused(webp, 'image/png', 415); // content does not match the declared type
  await refused(Buffer.from('<html><script>alert(1)</script></html>'), 'image/png', 415);
  await refused(Buffer.alloc(512 * 1024 + 1, 1), 'image/png', 413);
  await refused(await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).png().toBuffer(), 'image/png', 422);
  await refused(await sharp({ create: { width: 2100, height: 40, channels: 3, background: 'red' } }).png().toBuffer(), 'image/png', 422);
  for (const evil of [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" width="40" height="40"/>',
    '<svg/onload=alert(1) width="40" height="40"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><image href="https://example.test/x.png" width="40" height="40"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="40" height="40"><use xlink:href="file:///etc/passwd#x"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect style="fill:url(https://example.test/a)" width="40" height="40"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><foreignObject><div>x</div></foreignObject></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="9" height="9"/></a></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://example.test/a.css);</style></svg>',
    '<html><svg xmlns="http://www.w3.org/2000/svg"/></html>',
  ]) {
    assert(!svgIsSafe(evil), evil);
    await refused(Buffer.from(evil), 'image/svg+xml', 422);
  }
  assert(svgIsSafe(svg));
  const oversized = new Request('http://local.test/x', { method: 'POST', body: Buffer.alloc(600 * 1024), headers: { 'content-type': 'image/png' } });
  await assert.rejects(readLimited(oversized), status(413));
  const lying = new Request('http://local.test/x', {
    method: 'POST',
    body: new ReadableStream({
      start(c) {
        for (let i = 0; i < 9; i++) c.enqueue(new Uint8Array(64 * 1024));
        c.close();
      },
    }),
    headers: { 'content-type': 'image/png' },
    duplex: 'half',
  } as RequestInit);
  await assert.rejects(readLimited(lying), status(413));
  ok('logo upload: PNG/WebP/SVG accepted and re-encoded; bad type, mismatch, oversize, dimensions, unsafe SVG refused');

  // ---- 6. Upload permissions, approval gate, public payload, ordering.
  const image = await normalizeLogo(png, 'image/png');
  await assert.rejects(run((tx) => storeLogo(tx, student, 'Туршилт сурагч', image)), status(403));
  await assert.rejects(run((tx) => storeLogo(tx, adminOnly, 'Туршилт админ', image)), status(403));
  await assert.rejects(run((tx) => storeLogo(tx, volunteer, 'Туршилт', image)), status(403));
  const a1 = (await run((tx) => storeLogo(tx, sponsor, 'Туршилт Түнш ХХК', image))).asset;
  const a2 = (await run((tx) => storeLogo(tx, sponsor2, 'Туршилт Хоёр ХХК', image))).asset;
  const a3 = (await run((tx) => storeLogo(tx, organizer, 'Туршилт Гурав', image))).asset;
  for (let i = 0; i < 4; i++) await run((tx) => storeLogo(tx, sponsor, 'Туршилт Түнш ' + i, image));
  await assert.rejects(run((tx) => storeLogo(tx, sponsor, 'Туршилт илүү', image)), status(409));
  const publicAssets = async () => (await publicLogos(db)).map((l) => l.asset);
  assert.deepEqual(await publicAssets(), ['legacy-approved.png'], 'pending uploads are never public');
  assert(await run((tx) => mayPreview(tx, sponsor, sponsor.id)));
  assert(!(await run((tx) => mayPreview(tx, sponsor2, sponsor.id))), 'another sponsor cannot preview');
  assert(await run((tx) => mayPreview(tx, organizer, sponsor.id)));
  assert(!(await run((tx) => mayPreview(tx, adminOnly, sponsor.id))), 'admin alone cannot preview');
  assert(!(await run((tx) => mayPreview(tx, student, sponsor.id))));
  // Sponsors cannot review; rejection needs a reason.
  await assert.rejects(run((tx) => logoOperation(tx, sponsor, { op: 'logo-review', asset: a1, decision: 'approved', reason: '' })), status(403));
  await assert.rejects(
    run((tx) => logoOperation(tx, organizer, { op: 'logo-review', asset: a2, decision: 'rejected', reason: ' ' })),
    status(400),
  );
  // The database refuses a reasonless rejection too.
  await assert.rejects(
    db.update(s.osLogos).set({ status: 'rejected', reason: '' }).where(eq(s.osLogos.asset, a2)),
    dbRule(/os_logos_reason_ck/),
  );
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-review', asset: a2, decision: 'rejected', reason: 'Чанар муу' }));
  // Concurrent approvals still produce distinct, gap-free positions.
  await Promise.all([a1, a3].map((asset) => run((tx) => logoOperation(tx, organizer2, { op: 'logo-review', asset, decision: 'approved', reason: '' }))));
  let order = await publicAssets();
  assert.equal(order[0], 'legacy-approved.png');
  assert.deepEqual([...order].sort(), ['legacy-approved.png', a1, a3].sort());
  assert(!order.includes(a2) && !order.includes('legacy-hidden.png'));
  const positions = async () => (await db.select({ a: s.osLogos.asset, p: s.osLogos.position, st: s.osLogos.status }).from(s.osLogos)).filter((r) => r.st === 'approved').map((r) => r.p).sort();
  assert.deepEqual(await positions(), [0, 1, 2]);
  const last = order[2];
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-move', asset: last, direction: 'up' }));
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-move', asset: last, direction: 'up' }));
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-move', asset: last, direction: 'up' })); // already first: no-op
  order = await publicAssets();
  assert.equal(order[0], last);
  assert.deepEqual(await positions(), [0, 1, 2]);
  assert.deepEqual(order, await publicAssets(), 'deterministic order');
  await assert.rejects(run((tx) => logoOperation(tx, organizer, { op: 'logo-move', asset: a2, direction: 'up' })), status(409));
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-edit', asset: a1, alt: 'Туршилт Түнш Нэг', link: 'https://example.test/' }));
  const pub = await publicLogos(db);
  assert.equal(pub.find((l) => l.asset === a1)!.link, 'https://example.test/');
  assert(pub.every((l) => Object.keys(l).sort().join() === 'action,alt,approved,asset,link,position'), 'no uploader/review data in public payload');
  // Withdrawing approval removes it from the public strip immediately.
  await run((tx) => logoOperation(tx, organizer, { op: 'logo-review', asset: a1, decision: 'pending', reason: '' }));
  assert(!(await publicAssets()).includes(a1));
  assert.deepEqual(await positions(), [0, 1]);
  // The earlier `logo` portal operation keeps working through the same gate.
  await run((tx) => operate(tx, organizer, { action: 'logo', asset: a1, alt: 'Туршилт Түнш Нэг', position: 0, link: '', approved: true }));
  assert((await publicAssets()).includes(a1));
  // Sponsor sees only their own logos, with status and reason; never another sponsor's.
  const mine = await run((tx) => ownLogos(tx, sponsor2));
  assert.deepEqual(mine.map((l) => [l.asset, l.status, l.reason]), [[a2, 'rejected', 'Чанар муу']]);
  const sponsorDesk = await run((tx) => desk(tx, sponsor, 'sponsor'));
  assert('logos' in sponsorDesk && sponsorDesk.logos.every((l) => l.asset !== a2 && l.asset !== a3));
  const queue = await run((tx) => logoQueue(tx));
  assert.deepEqual([...new Set(queue.map((l) => l.status))], ['approved', 'pending', 'rejected']);
  // The legacy-compatible details mirror never contradicts the status column.
  const mirror = await db.select({ st: s.osLogos.status, d: s.osLogos.details }).from(s.osLogos);
  assert(mirror.every((r) => r.d.approved === (r.st === 'approved')));
  ok('logo permissions, review with reason, approval gate on the public payload, concurrent approvals, ordering');

  // ---- 7. Desk payloads per space.
  const orgDesk = await run((tx) => desk(tx, organizer, 'org'));
  assert('tasks' in orgDesk && 'taskStaff' in orgDesk && orgDesk.me === organizer.id);
  assert(!orgDesk.tasks.some((t) => t.id === t5));
  const judgeDesk = await run((tx) => desk(tx, judge, 'judge'));
  assert('myTasks' in judgeDesk && judgeDesk.myTasks.every((t) => t.assignee?.id === judge.id) && judgeDesk.myTasks.length === 1);
  const checkinDesk = await run((tx) => desk(tx, volunteer, 'checkin'));
  assert('myTasks' in checkinDesk && checkinDesk.myTasks.map((t) => t.id).join() === t1);
  await assert.rejects(run((tx) => desk(tx, volunteer, 'org')), status(403));
  await assert.rejects(run((tx) => desk(tx, sponsor, 'org')), status(403));
  const count = await db.execute(sql`select count(*)::int as n from os_checklist where deleted_at is null`);
  assert.equal((count as unknown as { rows: { n: number }[] }).rows[0].n, orgDesk.tasks.length);
  ok('desk payloads: organizer board, assignee-only lists for judge/check-in, others denied');

  console.log(`orgops: ${passed} checks passed`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
