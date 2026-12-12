// Disposable, empty local PostgreSQL only. No .env loading.
import { validOrder } from '../src/server/darkhan-ranking';
import assert from 'node:assert/strict';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id } from '../src/lib/darkhan';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import { submitApplication, reviewApplication, updateForm } from '../src/server/os-enrollment';
import { myTicket, scanTicket } from '../src/server/os-live';
import { createTeam, invite, answerInvite, saveProject, submitProject } from '../src/server/os-projects';
import { deliverNotifications } from '../src/server/os-notifications';
import { desk } from '../src/server/darkhan-view';
import { operate } from '../src/server/darkhan-operations';
import { staffInvite, preview } from '../src/server/darkhan-staff';
import { rolesFor } from '../src/server/darkhan-access';
import { can, darkhanAdmin } from '../src/server/os-access';
import type { Actor } from '../src/server/os-access';
import { createRound, transitionRound, assignJudge, recuse, score, publicResults } from '../src/server/os-judging';

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/postgres');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  assert(validOrder([1, 2, 3, 4, 5, 0]) && !validOrder([0, 2, 3, 4, 5, 0]) && !validOrder([20]));
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  const migration = drizzle(pool);
  await migrate(migration, { migrationsFolder: 'drizzle' });
  await migrate(migration, { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const users = await db
    .insert(s.users)
    .values(
      Array.from({ length: 183 }, (_, i) => ({
        email: 'fixture' + i + '@htd.test',
        passwordHash: 'fixture',
        emailVerifiedAt: new Date(),
        totpEnabledAt: new Date(),
      })),
    )
    .returning();
  const [owner, ...others]: Actor[] = users.map((u, i) => ({ id: u.id, founder: i === 0, mfa: true, grants: [] }));
  const students = others.slice(0, 152);
  const judges = others.slice(152, 155);
  const sponsors = others.slice(155, 157);
  const coaches = others.slice(157, 178),
    staff = others.slice(178);
  await db.insert(s.userRoles).values({ userId: owner.id, role: 'admin', staffAuthorized: true });
  process.env.HTD_EDUCATION_ADMIN = 'edu@fixture.test,second@fixture.test';
  assert(!darkhanAdmin('edu@fixture.test'));
  process.env.HTD_EDUCATION_ADMIN = 'edu@fixture.test';
  assert(darkhanAdmin('edu@fixture.test') && !darkhanAdmin('second@fixture.test'));
  process.env.HTD_COUNCIL_ADMINS = 'one@fixture.test,two@fixture.test';
  assert(darkhanAdmin('two@fixture.test') && !darkhanAdmin('three@fixture.test'));
  const scope = { organizationId: 'hack-the-darkhan', eventId: id };
  for (const role of ['organizer', 'judge', 'mentor'] as const) {
    const result = await run((tx) => staffInvite(tx, owner, { action: 'issue', role }));
    const token = result.token!;
    assert.equal((await run((tx) => preview(tx, token))).role, role);
    const claim = (a: Actor) => run((tx) => staffInvite(tx, a, { action: 'claim', token }));
    await assert.rejects(claim(staff[2]), { status: 403 });
    for (const a of role === 'mentor' ? coaches : staff.slice(0, 2)) {
      await run((tx) => staffInvite(tx, owner, { action: 'approve', enabled: true, userId: a.id, role }));
      await assert.rejects(claim({ ...a, mfa: false }), { status: 403 });
      await claim(a);
      await claim(a);
      a.grants = await db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, a.id));
      assert.equal(a.grants.filter((g) => g.role === role).length, 1);
      if (role === 'organizer') assert(!can(a, 'judging.score', scope));
    }
    await db
      .update(s.osStaffLinks)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(s.osStaffLinks.role, role));
    await assert.rejects(
      run((tx) => preview(tx, token)),
      { status: 403 },
    );
    await run((tx) => staffInvite(tx, owner, { action: 'revoke', role }));
    await assert.rejects(claim(role === 'mentor' ? coaches[0] : staff[0]), { status: 403 });
  }
  assert.deepEqual(await run((tx) => rolesFor(tx, staff[0])), ['judge', 'org']);
  assert.equal((await db.select().from(s.osApplications)).length, 0);
  console.log('shared codes, roster, revocation, repeat claims, multi-role and exact admin allowlist passed');
  for (const person of sponsors)
    person.grants = await db
      .insert(s.scopedRoleGrants)
      .values({ userId: person.id, eventId: id, role: 'sponsor' })
      .returning();
  for (const j of judges)
    j.grants = await db.insert(s.scopedRoleGrants).values({ userId: j.id, eventId: id, role: 'judge' }).returning();
  await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_OPEN' }).where(eq(s.eventSettings.eventId, id));
  await run((tx) =>
    updateForm(tx, owner, id, {
      open: true,
      policy: 'Synthetic fixture only',
      policyVersion: 'TEST',
      questions: [],
      expectedRevision: 0,
    }),
  );
  const apply = (a: Actor) =>
    run((tx) =>
      submitApplication(tx, a, id, {
        revision: 1,
        acceptedPolicy: true,
        adult: false,
        answers: { name: 'Сурагч', school: 'Сургууль', skill: 'Код', intro: 'Туршилтын сурагч', plan: 'Багтай' },
      }),
    );
  await assert.rejects(apply(sponsors[0]), { status: 403 });
  await assert.rejects(
    run((tx) => desk(tx, sponsors[0], 'org')),
    { status: 403 },
  );
  await run((tx) =>
    operate(tx, sponsors[0], { action: 'badge', printName: 'Түнш', size: 'M', sponsorEmail: true, discord: 'example' }),
  );
  const post = () =>
    run((tx) => operate(tx, owner, { action: 'briefing', approved: true, body: 'Түншийн туршилтын мэдээ' }));
  await Promise.all([post(), post()]);
  const view = await run((tx) => desk(tx, sponsors[0], 'sponsor'));
  assert(view.role === 'sponsor' && view.briefings.length === 1 && !('accounts' in view) && !('roster' in view));
  const coach = (a: Actor) =>
    run((tx) =>
      operate(tx, a, {
        action: 'coach',
        printName: 'Ментор',
        adult: true,
        acceptedPolicy: true,
        revision: 1,
        expertise: ['Код'],
        bio: 'Сургалтын зөвлөх',
      }),
    );
  await coach(staff[3]);
  await assert.rejects(
    run((tx) => desk(tx, staff[3], 'mentor')),
    { status: 403 },
  );
  await Promise.all(coaches.map(coach));
  const roster = await db.select().from(s.osMentorIntake);
  assert.equal(roster.filter((r) => r.seat).length, 20);
  const full = roster.filter((r) => r.full);
  assert.equal(full.length, 1);
  await coach(coaches.find((c) => c.id === full[0].userId)!);
  assert.equal((await db.select().from(s.osMentorIntake)).filter((r) => r.seat).length, 20);
  console.log('21 authorized mentors → 20 seats, one full, public interest isolated');
  const rows = await Promise.all(students.map(apply));
  assert.equal(rows.filter((r) => r.status === 'submitted').length, 150);
  assert.deepEqual(
    rows
      .filter((r) => r.status === 'waitlist')
      .map((r) => r.queueNo)
      .sort(),
    [151, 152],
  );
  assert.equal((await apply(students[0])).queueNo, rows[0].queueNo);
  assert.equal((await deliverNotifications('none')).processed, 0);
  const sent: { to: string; text: string }[] = [];
  async function drain() {
    for (let i = 0; i < 60; i++) {
      const result = await deliverNotifications('smtp', async (mail) => {
        sent.push(mail);
        return { sent: true, transport: 'smtp' };
      });
      if (!result.processed) return;
    }
    throw Error('mail queue did not drain');
  }
  await drain();
  assert.equal(sent.length, 153);
  assert.equal(sent.filter((m) => m.text.includes('Түншийн')).length, 1);
  assert.equal(sent.filter((m) => m.text.includes('Хүлээлгийн')).length, 2);
  assert.equal(sent.filter((m) => m.text.includes('эрх баталгаажлаа')).length, 0);
  const ordered = students
    .slice()
    .sort((a, b) => rows.find((r) => r.userId === a.id)!.queueNo! - rows.find((r) => r.userId === b.id)!.queueNo!);
  await assert.rejects(
    run((tx) => myTicket(tx, ordered[150], id, true)),
    { status: 403 },
  );
  const admit = (a: Actor, verified?: true) =>
    run((tx) => reviewApplication(tx, owner, id, { userId: a.id, status: 'accepted', verified }));
  await assert.rejects(admit(ordered[0]), { status: 403 });
  await assert.rejects(admit(ordered[150], true), { code: 'capacity_full' });
  await Promise.all(ordered.slice(0, 6).map((a) => admit(a, true)));
  console.log('152 concurrent applications, repeat, waitlist, consent passed');
  await run((tx) => reviewApplication(tx, owner, id, { userId: ordered[149].id, status: 'rejected' }));
  await Promise.all([admit(ordered[150], true), admit(ordered[150], true)]);
  await drain();
  assert.equal(sent.filter((m) => m.text.includes('эрх баталгаажлаа')).length, 7);
  assert.equal(sent.filter((m) => m.to === users.find((u) => u.id === ordered[150].id)!.email).length, 2);
  console.log('fake email, no provider, sponsor isolation, opt-in, deduplication and waitlist promotion passed');
  const [one, two, ...members] = ordered;
  const team = await run((tx) => createTeam(tx, one, id, { name: 'Сар', recruiting: true }));
  await run((tx) => createTeam(tx, two, id, { name: 'Нар', recruiting: true }));
  await Promise.all(
    members.slice(0, 4).map((a) => run((tx) => operate(tx, a, { action: 'request', teamId: team.id }))),
  );
  const invites = await Promise.all(
    members.slice(0, 4).map((a) => run((tx) => invite(tx, one, id, { teamId: team.id, userId: a.id }))),
  );
  const joined = await Promise.allSettled(
    invites.map((v, i) => run((tx) => answerInvite(tx, members[i], id, { invitationId: v.id, accept: true }))),
  );
  assert.equal(joined.filter((r) => r.status === 'fulfilled').length, 3);
  await run((tx) => operate(tx, owner, { action: 'stock', total: 1, kind: 'arduino' }));
  const claim = (a: Actor) => run((tx) => operate(tx, a, { action: 'claim', kind: 'arduino' }));
  await assert.rejects(claim(one), { status: 403 });
  await db
    .update(s.eventSettings)
    .set({ lifecycle: 'EVENT_LIVE', submissionsApproved: true })
    .where(eq(s.eventSettings.eventId, id));
  const claims = await Promise.allSettled([one, two].map(claim));
  assert.equal(claims.filter((c) => c.status === 'fulfilled').length, 1);
  await claim(claims[0].status === 'fulfilled' ? one : two);
  const ticket = await run((tx) => myTicket(tx, one, id, true));
  await assert.rejects(
    run((tx) => scanTicket(tx, two, id, ticket!.token)),
    { status: 403 },
  );
  const scans = await Promise.all([1, 2].map(() => run((tx) => scanTicket(tx, owner, id, ticket!.token))));
  assert.equal(scans.filter((t) => t.changed).length, 1);
  const draft = (expectedRevision: number) =>
    run((tx) => saveProject(tx, one, id, { title: 'Сар', summary: 'Төсөл', expectedRevision }));
  await draft(0);
  const send = (r: number) => run((tx) => submitProject(tx, one, id, r));
  const [a, b] = await Promise.all([send(1), send(1)]);
  assert.equal(a.id, b.id);
  assert.equal((await draft(1)).booth, 1);
  const submission = await send(2);
  assert.equal((await db.select().from(s.osProjects))[0].booth, 1);
  console.log('team cap, stock race, repeat scan, stable booth passed');
  const round = await run((tx) =>
    createRound(tx, owner, id, {
      name: 'Жишээ',
      minimumJudges: 3,
      criteria: [{ key: 'work', label: 'Ажил', weight: 100 }],
    }),
  );
  const [guide] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, team.id));
  assert(guide);
  await db.insert(s.scopedRoleGrants).values({ userId: guide.mentorId, eventId: id, role: 'judge' });
  await assert.rejects(
    run((tx) =>
      assignJudge(tx, owner, id, { judgeId: guide.mentorId, submissionId: submission.id, roundId: round.id }),
    ),
    { status: 403 },
  );
  await db.insert(s.scopedRoleGrants).values({ userId: one.id, eventId: id, role: 'judge' });
  await assert.rejects(
    run((tx) => assignJudge(tx, owner, id, { judgeId: one.id, submissionId: submission.id, roundId: round.id })),
    { status: 403 },
  );
  const publish = () =>
    run((tx) => transitionRound(tx, owner, id, { roundId: round.id, state: 'published', publicationApproved: true }));
  await run((tx) => transitionRound(tx, owner, id, { roundId: round.id, state: 'open' }));
  const conflicted = await run((tx) =>
    assignJudge(tx, owner, id, { judgeId: staff[0].id, roundId: round.id, submissionId: submission.id }),
  );
  await run((tx) => recuse(tx, staff[0], id, { assignmentId: conflicted.id, reason: 'Хамааралтай' }));
  await assert.rejects(
    run((tx) =>
      score(tx, staff[0], id, { assignmentId: conflicted.id, values: { work: 10 }, note: '', finalize: true }),
    ),
  );
  await assert.rejects(draft(2), { code: 'pinned' });
  for (const j of judges) {
    const assignment = await run((tx) =>
      assignJudge(tx, owner, id, { judgeId: j.id, roundId: round.id, submissionId: submission.id }),
    );
    await assert.rejects(publish(), { code: 'evaluation_pending' });
    await run((tx) =>
      score(tx, j, id, { assignmentId: assignment.id, values: { work: 8 }, note: 'private', finalize: true }),
    );
  }
  await publish();
  assert.deepEqual((await publicResults(id, round.id)).results, [{ rank: 1, title: 'Сар', team: 'Сар' }]);
  console.log('three judges and minimal leaderboard passed');
  await db.execute(sql`select 1`);
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
