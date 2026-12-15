// Disposable, empty local PostgreSQL only. No .env loading.
import { validOrder } from '../src/server/darkhan-ranking';
import assert from 'node:assert/strict';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id } from '../src/lib/darkhan';
import { dbDiagnosis, getDb, schema as s, type Tx } from '../src/server/db/client';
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

// Official §9 submission fields (synthetic); the full rule set is covered by scripts/test-hardware.ts.
const fixtureDetails = { problem: 'Туршилт', solution: 'Туршилт', evidence: 'Туршилт', contributions: 'Туршилт', mentorHelp: 'Аваагүй', prior: 'Байхгүй', ai: 'Ашиглаагүй', sources: 'Туршилт', future: 'Туршилт', codeUrl: 'https://example.org/fixture' };
// Drizzle wraps driver errors; the database rule message is on the cause.
const dbRule = (re: RegExp) => (e: unknown) => {
  const err = e as { message?: string; cause?: { message?: string } };
  return re.test(String(err.cause?.message ?? '') + ' ' + String(err.message ?? ''));
};
async function main() {
  const memory = !process.env.DATABASE_URL && process.env.PGLITE_DIR === 'memory://';
  if (!memory) assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/postgres');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  assert(validOrder([1, 2, 3, 4, 5, 0]) && !validOrder([0, 2, 3, 4, 5, 0]) && !validOrder([20]));
  if (!memory) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
    const migration = drizzle(pool);
    await migrate(migration, { migrationsFolder: 'drizzle' });
    await migrate(migration, { migrationsFolder: 'drizzle' });
    await pool.end();
  }
  const db = await getDb();
  assert.deepEqual(await dbDiagnosis(), { ok: true });
  assert.equal((await db.select().from(s.osSchools).where(eq(s.osSchools.eventId, id))).length, 0);
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const users = await db
    .insert(s.users)
    .values(
      Array.from({ length: 135 }, (_, i) => ({
        email: 'fixture' + i + '@htd.test',
        passwordHash: 'fixture',
        emailVerifiedAt: new Date(),
        totpEnabledAt: new Date(),
      })),
    )
    .returning();
  const [owner, ...others]: Actor[] = users.map((u, i) => ({ id: u.id, founder: i === 0, mfa: true, grants: [] }));
  const students = others.slice(0, 102);
  const judges = others.slice(102, 107);
  const sponsors = others.slice(107, 109);
  const coaches = others.slice(109, 130),
    staff = others.slice(130);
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
  // 102 synthetic applicants from 13 approved schools in the queue; capacity 100 leaves two on the waitlist.
  const schoolName = (i: number) => 'Жишээ сургууль ' + (i + 1);
  await assert.rejects(
    run((tx) => operate(tx, students[0], { action: 'school', name: schoolName(0) })),
    { status: 403 },
  );
  for (let i = 0; i < 13; i++) await run((tx) => operate(tx, owner, { action: 'school', name: schoolName(i) }));
  await run((tx) => operate(tx, owner, { action: 'school', name: '  жишээ   СУРГУУЛЬ 1 ' }));
  assert.equal((await db.select().from(s.osSchools)).length, 13);
  const schoolOf = new Map(students.map((a, i) => [a.id, schoolName(i % 13)]));
  const apply = (a: Actor, school = schoolOf.get(a.id) ?? schoolName(0), adult = false) =>
    run((tx) =>
      submitApplication(tx, a, id, {
        revision: 1,
        acceptedPolicy: true,
        adult,
        answers: { name: 'Сурагч', school, skill: 'Код', intro: 'Туршилтын сурагч', plan: 'Багтай' },
      }),
    );
  const [adultUser, outsider, ninth, ...spare]: Actor[] = (
    await db
      .insert(s.users)
      .values(
        Array.from({ length: 6 }, (_, i) => ({
          email: 'extra' + i + '@htd.test',
          passwordHash: 'fixture',
          emailVerifiedAt: new Date(),
          totpEnabledAt: new Date(),
        })),
      )
      .returning()
  ).map((u) => ({ id: u.id, founder: false, mfa: true, grants: [] }));
  await assert.rejects(apply(adultUser, schoolName(0), true), { code: 'builder_age' });
  await assert.rejects(apply(outsider, 'Их сургууль'), { code: 'school_not_eligible' });
  assert.equal((await db.select().from(s.osApplications)).length, 0);
  console.log('adult builder and non-approved school rejected; school names normalised');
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
  assert.deepEqual(Object.keys(view.stats).sort(), ['admitted', 'booths', 'schools', 'teams']);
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
  const rows = await Promise.all(students.map((a) => apply(a)));
  assert.equal(rows.find((row) => row.queueNo === 100)?.status, 'submitted');
  assert.equal(rows.find((row) => row.queueNo === 101)?.status, 'waitlist');
  assert.equal(rows.filter((r) => r.status === 'submitted').length, 100);
  assert.deepEqual(
    rows
      .filter((r) => r.status === 'waitlist')
      .map((r) => r.queueNo)
      .sort(),
    [101, 102],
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
  assert.equal(sent.length, 103);
  assert.equal(sent.filter((m) => m.text.includes('Түншийн')).length, 1);
  assert.equal(sent.filter((m) => m.text.includes('Хүлээлгийн')).length, 2);
  assert.equal(sent.filter((m) => m.text.includes('эрх баталгаажлаа')).length, 0);
  const ordered = students
    .slice()
    .sort((a, b) => rows.find((r) => r.userId === a.id)!.queueNo! - rows.find((r) => r.userId === b.id)!.queueNo!);
  await assert.rejects(
    run((tx) => myTicket(tx, ordered[100], id, true)),
    { status: 403 },
  );
  const admit = (a: Actor, verified?: true) =>
    run((tx) => reviewApplication(tx, owner, id, { userId: a.id, status: 'accepted', verified }));
  await assert.rejects(admit(ordered[0]), { status: 403 });
  await assert.rejects(admit(ordered[100], true), { code: 'capacity_full' });
  await Promise.all(ordered.slice(0, 6).map((a) => admit(a, true)));
  console.log('102 concurrent applications, repeat, waitlist, consent passed');
  await run((tx) => reviewApplication(tx, owner, id, { userId: ordered[99].id, status: 'rejected' }));
  await Promise.all([admit(ordered[100], true), admit(ordered[100], true)]);
  await drain();
  assert.equal(sent.filter((m) => m.text.includes('эрх баталгаажлаа')).length, 7);
  assert.equal(sent.filter((m) => m.to === users.find((u) => u.id === ordered[100].id)!.email).length, 2);
  console.log('fake email, no provider, sponsor isolation, opt-in, deduplication and waitlist promotion passed');
  // A 9th student from one school: waitlisted in the queue and refused at admission by the server and the database.
  const ninthRow = await apply(ninth, schoolName(0));
  assert.equal(ninthRow.status, 'waitlist');
  const fromFirst = ordered.filter((a) => schoolOf.get(a.id) === schoolName(0) && a.id !== ordered[99].id);
  for (const a of fromFirst) {
    const [row] = await db.select().from(s.osApplications).where(eq(s.osApplications.userId, a.id));
    if (row.status !== 'accepted') await admit(a, true);
  }
  assert.equal(
    (await db.select().from(s.osApplications)).filter((r) => r.status === 'accepted' && r.schoolKey === 'жишээ сургууль 1').length,
    8,
  );
  await assert.rejects(admit(ninth, true), { code: 'school_limit' });
  await assert.rejects(
    db.execute(sql`update os_applications set status='accepted', verified_at=now() where user_id=${ninth.id}`),
    dbRule(/htd_rule: school_limit/),
  );
  await assert.rejects(
    db.execute(sql`insert into os_applications(event_id,user_id,status,revision,answers,questions,policy_version,accepted_policy,queue_no,adult,verified_at)
      values (${id},${spare[0].id},'accepted',1,'{"school":"Жишээ сургууль 2"}'::jsonb,'[]'::jsonb,'TEST','x',9999,true,now())`),
    dbRule(/darkhan_minor_builder/),
  );
  console.log('9th student per school refused by server and database; adult admission refused by database');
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
  const outs = await Promise.all([1, 2].map(() => run((tx) => scanTicket(tx, owner, id, ticket!.token, 'out'))));
  assert.equal(outs.filter((t) => t.changed).length, 1);
  const back = await run((tx) => scanTicket(tx, owner, id, ticket!.token, 'in'));
  assert(back.changed && back.checkedOutAt === null);
  const otherTicket = await run((tx) => myTicket(tx, two, id, true));
  await assert.rejects(run((tx) => scanTicket(tx, owner, id, otherTicket!.token, 'out')), { code: 'not_checked_in' });
  assert.equal(
    (await db.select().from(s.osAudit)).filter((a) => a.action.startsWith('ticket_')).map((a) => a.action).sort().join(),
    'ticket_checked_in,ticket_checked_out,ticket_reentered',
  );
  const draft = (expectedRevision: number) =>
    run((tx) => saveProject(tx, one, id, { title: 'Сар', summary: 'Төсөл', category: 'digital', details: fixtureDetails, expectedRevision }));
  await draft(0);
  const send = (r: number) => run((tx) => submitProject(tx, one, id, r));
  const [a, b] = await Promise.all([send(1), send(1)]);
  assert.equal(a.id, b.id);
  assert.equal((await draft(1)).booth, 1);
  const submission = await send(2);
  assert.equal((await db.select().from(s.osProjects))[0].booth, 1);
  console.log('team cap, stock race, repeat scan, stable booth passed');
  const rubric = [20, 25, 15, 25, 15].map((weight, i) => ({ key: 'c' + i, label: 'Шалгуур ' + (i + 1), weight }));
  const marks = (v: number) => Object.fromEntries(rubric.map((c) => [c.key, v]));
  await assert.rejects(
    run((tx) => createRound(tx, owner, id, { name: 'Буруу', minimumJudges: 3, criteria: [{ key: 'work', label: 'Ажил', weight: 100 }] })),
    { code: 'rubric' },
  );
  await assert.rejects(
    run((tx) => createRound(tx, owner, id, { name: 'Буруу', minimumJudges: 2, criteria: rubric })),
    { code: 'rubric' },
  );
  await assert.rejects(
    run((tx) => createRound(tx, owner, id, { name: 'Финал', stage: 'final', minimumJudges: 3, criteria: rubric })),
    { code: 'expo_pending' },
  );
  const round = await run((tx) =>
    createRound(tx, owner, id, {
      name: 'Жишээ',
      minimumJudges: 3,
      criteria: rubric,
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
      score(tx, staff[0], id, { assignmentId: conflicted.id, values: marks(10), note: '', finalize: true }),
    ),
  );
  await assert.rejects(draft(2), { code: 'pinned' });
  for (const j of judges) {
    const assignment = await run((tx) =>
      assignJudge(tx, owner, id, { judgeId: j.id, roundId: round.id, submissionId: submission.id }),
    );
    await assert.rejects(publish(), { code: 'evaluation_pending' });
    await run((tx) =>
      score(tx, j, id, { assignmentId: assignment.id, values: marks(8), note: 'private', finalize: true }),
    );
  }
  await publish();
  assert.deepEqual(await publicResults(id, round.id), {
    stage: 'expo',
    results: [{ title: 'Сар', team: 'Сар', category: 'digital' }],
  });
  console.log('rubric, five judges, recusal exclusion and finalist-only public EXPO view passed');

  // Cross-role denial.
  await assert.rejects(run((tx) => desk(tx, one, 'org')), { status: 403 });
  await assert.rejects(run((tx) => desk(tx, judges[0], 'org')), { status: 403 });
  await assert.rejects(run((tx) => desk(tx, coaches[1], 'judge')), { status: 403 });
  await assert.rejects(run((tx) => operate(tx, judges[0], { action: 'task', title: 'x' })), { status: 403 });

  // Team cap: 40 teams, the 41st is refused by the server and by the database.
  const captains: Actor[] = [];
  // Admission happens before the event day; rewind the synthetic phase for this fixture only.
  await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_CLOSED' }).where(eq(s.eventSettings.eventId, id));
  for (const a of ordered.slice(6, 99)) {
    if (captains.length >= 39) break;
    const [row] = await db.select().from(s.osApplications).where(eq(s.osApplications.userId, a.id));
    if (row.status === 'accepted' && (await db.select().from(s.osTeamMembers).where(eq(s.osTeamMembers.userId, a.id))).length) continue;
    if (row.status !== 'accepted') {
      try {
        await admit(a, true);
      } catch (e) {
        if ((e as { code?: string }).code === 'school_limit') continue;
        throw e;
      }
    }
    captains.push(a);
  }
  assert.equal(captains.length, 39);
  await db.update(s.eventSettings).set({ lifecycle: 'EVENT_LIVE' }).where(eq(s.eventSettings.eventId, id));
  const made = await Promise.allSettled(
    captains.map((a, i) => run((tx) => createTeam(tx, a, id, { name: 'Баг ' + (i + 3), recruiting: false }))),
  );
  assert.equal(made.filter((r) => r.status === 'fulfilled').length, 38);
  assert.equal(made.filter((r) => r.status === 'rejected' && (r.reason as { code?: string }).code === 'team_limit').length, 1);
  assert.equal((await db.select().from(s.osTeams)).length, 40);
  await assert.rejects(
    db.execute(sql`insert into os_teams(id,event_id,name,recruiting,captain_id) values ('t41',${id},'Нэмэлт',false,${captains[0].id})`),
    dbRule(/htd_rule: team_limit/),
  );
  console.log('40-team cap enforced under concurrency by server and database (41st refused)');

  // Mentor cap: 20 mentors × 2 teams cover all 40 teams; a third team is refused.
  const guidance = await db.select().from(s.osGuidance);
  const loads = new Map<string, number>();
  for (const g of guidance) loads.set(g.mentorId, (loads.get(g.mentorId) ?? 0) + 1);
  assert.equal(guidance.length, 40);
  assert(Math.max(...loads.values()) <= 2);
  const [busyMentor] = [...loads.entries()].find(([, n]) => n === 2)!;
  const otherTeam = guidance.find((g) => g.mentorId !== busyMentor)!;
  await assert.rejects(
    run((tx) => operate(tx, owner, { action: 'mentor', teamId: otherTeam.teamId, mentorId: busyMentor })),
    { code: 'mentor_limit' },
  );
  await assert.rejects(
    db.execute(sql`update os_guidance set mentor_id=${busyMentor} where team_id=${otherTeam.teamId}`),
    dbRule(/htd_rule: mentor_limit/),
  );
  console.log('mentor cap of two teams enforced by server and database');

  // Categories, finalists and awards without duplicate cash prizes.
  const entrants = captains.filter((_, i) => made[i].status === 'fulfilled').slice(0, 6);
  const cats = ['digital', 'digital', 'engineering', 'engineering', 'open', 'open'] as const;
  for (const [i, a] of entrants.entries()) {
    await run((tx) => saveProject(tx, a, id, { title: 'Төсөл ' + (i + 1), summary: 'Туршилт', expectedRevision: 0 }));
    await assert.rejects(run((tx) => submitProject(tx, a, id, 1)), { code: 'category_required' });
    await run((tx) => saveProject(tx, a, id, { title: 'Төсөл ' + (i + 1), summary: 'Туршилт', category: cats[i], details: fixtureDetails, expectedRevision: 1 }));
    await run((tx) => submitProject(tx, a, id, 2));
  }
  const expo = await run((tx) => createRound(tx, owner, id, { name: 'EXPO', minimumJudges: 3, criteria: rubric }));
  await run((tx) => transitionRound(tx, owner, id, { roundId: expo.id, state: 'open' }));
  const subs = await db
    .select({ id: s.osSubmissions.id, project: s.osSubmissions.projectId, revision: s.osSubmissions.revision })
    .from(s.osSubmissions);
  const latest = new Map<string, string>();
  for (const x of subs.sort((a, b) => a.revision - b.revision)) latest.set(x.project, x.id);
  const points = [9, 7, 6, 8, 5, 4, 3]; // per project in insertion order
  const projects = await db.select().from(s.osProjects).orderBy(s.osProjects.booth);
  for (const [i, pr] of projects.entries())
    for (const j of judges) {
      const as = await run((tx) => assignJudge(tx, owner, id, { judgeId: j.id, roundId: expo.id, submissionId: latest.get(pr.id)! }));
      await run((tx) => score(tx, j, id, { assignmentId: as.id, values: marks(points[i]), note: '', finalize: true }));
    }
  await run((tx) => transitionRound(tx, owner, id, { roundId: expo.id, state: 'published', publicationApproved: true }));
  const expoView = await publicResults(id, expo.id);
  assert(expoView.stage === 'expo' && expoView.results!.length === 6);
  await assert.rejects(run((tx) => createRound(tx, owner, id, { name: 'Финал', stage: 'final', minimumJudges: 6, criteria: rubric })), { code: 'rubric' });
  const final = await run((tx) => createRound(tx, owner, id, { name: 'Финал', stage: 'final', minimumJudges: 5, criteria: rubric }));
  await run((tx) => transitionRound(tx, owner, id, { roundId: final.id, state: 'open' }));
  const finalists = new Set(expoView.results!.map((r) => r.title));
  const loser = projects.find((p) => !finalists.has(p.title))!;
  await assert.rejects(
    run((tx) => assignJudge(tx, owner, id, { judgeId: judges[0].id, roundId: final.id, submissionId: latest.get(loser.id)! })),
    { code: 'not_finalist' },
  );
  const finalPoints = new Map(projects.map((p, i) => [p.id, [6, 9, 5, 8, 7, 4, 3][i]]));
  for (const pr of projects.filter((p) => finalists.has(p.title)))
    for (const j of judges) {
      const as = await run((tx) => assignJudge(tx, owner, id, { judgeId: j.id, roundId: final.id, submissionId: latest.get(pr.id)! }));
      await run((tx) => score(tx, j, id, { assignmentId: as.id, values: marks(finalPoints.get(pr.id)!), note: '', finalize: true }));
    }
  await assert.rejects(
    run((tx) => assignJudge(tx, owner, id, { judgeId: staff[0].id, roundId: final.id, submissionId: latest.get(projects[0].id)! })),
    { code: 'judge_limit' },
  );
  await assert.rejects(
    run((tx) => transitionRound(tx, owner, id, { roundId: final.id, state: 'published' })),
    { status: 403 },
  );
  await run((tx) => transitionRound(tx, owner, id, { roundId: final.id, state: 'published', publicationApproved: true }));
  const result = await publicResults(id, final.id);
  assert(result.stage === 'final');
  const awards = result.awards!;
  assert.equal(awards.length, 4);
  assert.deepEqual(awards.map((a) => a.award), ['grand', 'digital', 'engineering', 'open']);
  assert.equal(new Set(awards.map((a) => a.title)).size, 4);
  assert.equal(awards[0].title, 'Төсөл 1');
  assert.equal(awards[1].title, 'Сар');
  assert(!JSON.stringify(result).includes('score') && !JSON.stringify(result).includes('projectId'));
  console.log('category awards + grand prize without duplicates, finalist gate and publication gate passed');
  await db.execute(sql`select 1`);
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
