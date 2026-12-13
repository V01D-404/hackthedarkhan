// Package `access` regression: host isolation (rolesFor / admits / can / guards), the login workspace selector,
// builder application (payload, duplicates, idempotency, capacity, school queue, waitlist), ticket issuance only
// for confirmed seats, and check-in states. Disposable local PostgreSQL only; synthetic fixtures; no .env loading.
//
// DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_access HTD_ENROLLMENT=local-test node --import tsx scripts/test-access.ts
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/htd_access', 'refusing to run on any other database');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  assert(!process.env.VERCEL && !process.env.HTD_HOSTED, 'never run against a hosted configuration');
  // The event portal flag is read at module load, so set it before the dynamic imports below.
  process.env.NEXT_PUBLIC_HTD_2027 = '1';
  delete process.env.HTD_PORTAL_ROUTING;

  const { eq, and, sql } = await import('drizzle-orm');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const { Pool } = await import('pg');
  const { DARKHAN: id, portal } = await import('../src/lib/darkhan');
  const { getDb, schema: s } = await import('../src/server/db/client');
  const access = await import('../src/server/access-spaces');
  const guard = await import('../src/server/darkhan-host-guard');
  const { rolesFor, allRolesFor, admits, hostFor } = await import('../src/server/darkhan-access');
  const { can } = await import('../src/server/os-access');
  const { desk } = await import('../src/server/darkhan-view');
  const { operate } = await import('../src/server/darkhan-operations');
  const { workspaceChoices, workspaceHref } = await import('../src/server/darkhan-workspaces');
  const { submitApplication, reviewApplication, updateForm, listApplications } = await import('../src/server/os-enrollment');
  const { myTicket, scanTicket } = await import('../src/server/os-live');
  const { checkinScan, checkinBoard, checkinScanInput } = await import('../src/server/darkhan-checkin');
  const { builderPayload, validateBuilderStep, builderSteps, REVIEW } = await import('../src/features/event/builder-application-rules');
  type Actor = import('../src/server/os-access').Actor;
  type Tx = import('../src/server/db/client').Tx;
  type SessionUser = import('../src/server/auth/session').SessionUser;
  assert(portal);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0', 'expects an empty database');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const scope = { organizationId: 'hack-the-darkhan', eventId: id };
  const status = (code: number) => (e: unknown) => (e as { status?: number }).status === code;

  // ---------------------------------------------------------------- fixtures
  let n = 0;
  async function person(grants: { role: string; org?: boolean }[] = [], options: { mfa?: boolean; founder?: boolean } = {}) {
    const mfa = options.mfa ?? true;
    const [u] = await db.insert(s.users).values({
      email: 'access' + n++ + '@fixture.test', passwordHash: 'fixture', emailVerifiedAt: new Date(),
      totpEnabledAt: mfa ? new Date(Date.now() - 60_000) : null, isFixture: true,
    }).returning();
    await db.insert(s.userProfiles).values({ userId: u.id, displayName: 'Туршилт ' + n });
    const rows = grants.length
      ? await db.insert(s.scopedRoleGrants).values(grants.map((g) => g.org
        ? { userId: u.id, organizationId: 'hack-the-darkhan', role: g.role as 'admin' }
        : { userId: u.id, eventId: id, role: g.role as 'judge' })).returning()
      : [];
    const actor: Actor = { id: u.id, founder: !!options.founder, mfa, grants: rows };
    return { user: u, actor };
  }
  async function sessionUser(user: { id: string; email: string }, mfaPassed: boolean): Promise<SessionUser> {
    const [session] = await db.insert(s.sessions).values({
      userId: user.id, tokenHash: randomBytes(32).toString('hex'), expiresAt: new Date(Date.now() + 3_600_000),
      mfaAt: mfaPassed ? new Date() : null,
    }).returning();
    return { id: user.id, email: user.email, displayName: 'Туршилт', emailVerified: true, roles: [], isFixture: true,
      mfa: { enabled: mfaPassed, passed: mfaPassed, staffPending: false }, sessionId: session.id };
  }
  const at = (a: Actor, space: import('../src/server/access-spaces').HostSpace): Actor => ({ ...a, space });

  const owner = await person([], { founder: true });
  const orgJudge = await person([{ role: 'organizer' }, { role: 'judge' }]);
  const judge = await person([{ role: 'judge' }]);
  const volunteer = await person([{ role: 'volunteer' }]);
  const sponsor = await person([{ role: 'sponsor' }]);
  const mentor = await person([{ role: 'mentor' }]);
  const mentorApplicant = await person([{ role: 'mentor' }]);
  const moderator = await person([{ role: 'moderator' }]);
  const noTotpOrganizer = await person([{ role: 'organizer' }], { mfa: false });
  const plain = await person();
  await db.insert(s.osMentorIntake).values({ eventId: id, userId: mentor.user.id, seat: 1, expertise: ['Код'], bio: 'Туршилтын ментор', policyVersion: 'TEST', adultConfirmed: true });

  // ---------------------------------------------------------------- 1. hosts and spaces (pure)
  for (const space of access.SPACE_IDS) {
    assert.equal(access.spaceForHost(access.SPACE_HOSTS[space]), space);
    assert.equal(hostFor(space), access.SPACE_HOSTS[space]);
  }
  assert.equal(access.spaceForHost('organization.hackthedarkhan.xyz'), 'org');
  for (const host of ['login.hackthedarkhan.xyz', 'www.hackthedarkhan.xyz', 'hackthedarkhan.xyz', 'api.hackthedarkhan.xyz', 'evil.example', ''])
    assert.equal(access.spaceForHost(host), null);
  assert(access.spaceAllows(undefined, ['org']) && !access.spaceAllows(null, ['org']) && !access.spaceAllows('judge', ['org']));
  assert.throws(() => guard.requireResourceSpace({ space: 'judge' }, 'PUT', 'application'), status(403));
  assert.throws(() => guard.requireResourceSpace({ space: null }, 'GET', 'ticket'), status(403));
  assert.throws(() => guard.requireResourceSpace({ space: null }, 'GET', 'unlisted-resource'), status(403));
  assert.throws(() => guard.requireSpace(null, ['admin']), status(403));
  assert.throws(() => guard.requireSpace('org', ['admin']), status(403));
  guard.requireSpace('admin', ['admin']);
  assert.throws(() => guard.requireResourceSpace({ space: 'app' }, 'GET', 'applications'), status(403));
  assert.throws(() => guard.requireResourceSpace({ space: 'org' }, 'POST', 'check-in'), status(403));
  assert.throws(() => guard.requireResourceSpace({ space: 'sponsor' }, 'GET', 'judge-work'), status(403));
  guard.requireResourceSpace({ space: 'app' }, 'PUT', 'application');
  guard.requireResourceSpace({ space: 'checkin' }, 'POST', 'check-in');
  guard.requireResourceSpace({ space: undefined }, 'GET', 'applications');
  guard.requireResourceSpace({ space: 'judge' }, 'GET', 'unlisted-resource');
  assert.throws(() => guard.requireOperationSpace({ space: null }, 'badge'), status(403));
  assert.throws(() => guard.requireOperationSpace({ space: 'app' }, 'school'), status(403));
  assert.throws(() => guard.requireOperationSpace({ space: 'judge' }, 'note'), status(403));
  assert.throws(() => guard.requireOperationSpace({ space: 'org' }, 'claim'), status(403));
  guard.requireOperationSpace({ space: 'sponsor' }, 'badge');
  guard.requireOperationSpace({ space: 'org' }, 'school');
  guard.requireOperationSpace({ space: undefined }, 'school');
  console.log('1. host → space mapping and request guards passed');

  // ---------------------------------------------------------------- 2. rolesFor / can matrix
  const roles = (a: Actor) => run((tx) => allRolesFor(tx, a));
  const expected: [string, Actor, string[]][] = [
    ['founder', owner.actor, ['org', 'admin']],
    ['organizer+judge', orgJudge.actor, ['judge', 'org']],
    ['judge', judge.actor, ['judge']],
    ['volunteer', volunteer.actor, ['checkin']],
    ['sponsor', sponsor.actor, ['sponsor']],
    ['seated mentor', mentor.actor, ['mentor']],
    ['mentor applicant', mentorApplicant.actor, ['app']],
    ['moderator only', moderator.actor, []],
    ['organizer without TOTP', noTotpOrganizer.actor, []],
    ['no grants', plain.actor, ['app']],
  ];
  for (const [label, a, want] of expected) assert.deepEqual(await roles(a), want, label);
  // Each host answers only its own space, even for multi-role accounts; hosts without a space answer none.
  for (const [label, a, want] of expected) {
    for (const space of access.SPACE_IDS) {
      const got = await run((tx) => rolesFor(tx, at(a, space)));
      assert.deepEqual(got, want.includes(space) ? [space] : [], label + ' @' + space);
    }
    assert.deepEqual(await run((tx) => rolesFor(tx, at(a, null))), [], label + ' @login');
    assert.deepEqual(await run((tx) => rolesFor(tx, at(a, undefined))), want, label + ' unrouted');
  }
  const multi = orgJudge.actor;
  assert(can(at(multi, 'judge'), 'judging.score', scope) && !can(at(multi, 'judge'), 'event.manage', scope));
  assert(can(at(multi, 'org'), 'event.manage', scope) && can(at(multi, 'org'), 'enrollment.manage', scope));
  assert(!can(at(multi, 'org'), 'judging.score', scope), 'judge powers never answer on the organizer host');
  assert(!can(at(multi, 'app'), 'event.manage', scope) && !can(at(multi, 'sponsor'), 'event.read', scope));
  // The identity host (no space) keeps account-level checks such as MCP consent; it serves no space data
  // (rolesFor/desk above and the route guards refuse it).
  assert(can(at(multi, null), 'event.manage', scope) === can(multi, 'event.manage', scope));
  assert(can(at(owner.actor, 'org'), 'event.manage', scope) && !can(at(owner.actor, 'org'), 'role.manage', scope));
  assert(can(at(owner.actor, 'admin'), 'role.manage', scope) && !can(at(owner.actor, 'judge'), 'event.manage', scope));
  // Admin space = role management + result publication only: no operations, enrollment or live data.
  for (const permission of ['event.manage', 'enrollment.manage', 'live.manage', 'judging.manage', 'mentor.manage'] as const)
    assert(!can(at(owner.actor, 'admin'), permission, scope), 'admin space has no ' + permission);
  assert.throws(() => guard.requireResourceSpace({ space: 'admin' }, 'GET', 'applications'), status(403));
  assert.throws(() => guard.requireOperationSpace({ space: 'admin' }, 'school'), status(403));
  await assert.rejects(run((tx) => operate(tx, at(owner.actor, 'admin'), { action: 'task', title: 'Туршилт' })), status(403));
  await assert.rejects(run((tx) => listApplications(tx, at(owner.actor, 'admin'), id)), status(403));
  await run((tx) => listApplications(tx, at(owner.actor, 'org'), id));
  assert(!can(at(owner.actor, 'checkin'), 'checkin.scan', scope), 'founder powers count only in org/admin spaces');
  assert(can(at(volunteer.actor, 'checkin'), 'checkin.scan', scope) && !can(at(volunteer.actor, 'org'), 'checkin.scan', scope));
  assert(!can(noTotpOrganizer.actor, 'event.manage', scope) && !can(at(noTotpOrganizer.actor, 'org'), 'event.manage', scope));
  for (const space of access.SPACE_IDS) assert(!can(at(sponsor.actor, space), 'event.read', scope), 'sponsor grants never read event data');
  // Desks: the data of a role only renders in its own space.
  await assert.rejects(run((tx) => desk(tx, at(multi, 'judge'), 'org')), status(403));
  await assert.rejects(run((tx) => desk(tx, at(multi, 'org'), 'judge')), status(403));
  await assert.rejects(run((tx) => desk(tx, at(sponsor.actor, 'sponsor'), 'org')), status(403));
  await assert.rejects(run((tx) => desk(tx, at(multi, null), 'org')), status(403));
  assert.equal((await run((tx) => desk(tx, at(multi, 'org'), 'org'))).role, 'org');
  assert.equal((await run((tx) => desk(tx, at(multi, 'judge'), 'judge'))).role, 'judge');
  const sponsorDesk = await run((tx) => desk(tx, at(sponsor.actor, 'sponsor'), 'sponsor'));
  for (const key of ['accounts', 'rounds', 'assignments', 'applications', 'teams', 'schools', 'policies'])
    assert(!(key in sponsorDesk), 'sponsor desk has no ' + key);
  assert(Object.values(sponsorDesk.stats).every((v) => typeof v === 'number'), 'sponsor stats are totals only');
  await assert.rejects(run((tx) => listApplications(tx, at(sponsor.actor, 'sponsor'), id)), status(403));
  await assert.rejects(run((tx) => listApplications(tx, at(multi, 'judge'), id)), status(403));
  await run((tx) => listApplications(tx, at(multi, 'org'), id));
  // Operations follow the host too.
  await assert.rejects(run((tx) => operate(tx, at(multi, 'judge'), { action: 'task', title: 'Туршилт' })), status(403));
  await run((tx) => operate(tx, at(multi, 'org'), { action: 'task', title: 'Туршилт' }));
  await assert.rejects(run((tx) => operate(tx, at(mentor.actor, 'app'), { action: 'note', teamId: crypto.randomUUID(), note: 'x' })), status(403));
  console.log('2. rolesFor / can / desk / operation isolation matrix passed (' + expected.length + ' accounts × ' + (access.SPACE_IDS.length + 2) + ' hosts)');

  // ---------------------------------------------------------------- 3. admission (admits) with real sessions
  const sOrgJudge = await sessionUser(orgJudge.user, true);
  const sNoTotp = await sessionUser(noTotpOrganizer.user, false);
  const sPlain = await sessionUser(plain.user, false);
  const admitted = async (u: SessionUser) => {
    const out: string[] = [];
    for (const space of access.SPACE_IDS) if (await admits(u, access.SPACE_HOSTS[space] as never)) out.push(space);
    return out;
  };
  assert.deepEqual(await admitted(sOrgJudge), ['judge', 'org']);
  assert(await admits(sOrgJudge, 'organization.hackthedarkhan.xyz' as never), 'organization. serves the organizer space');
  assert.deepEqual(await admitted({ ...sOrgJudge, space: null }), ['judge', 'org'], 'admission ignores the requesting host');
  assert.deepEqual(await admitted(sNoTotp), [], 'staff without a passed TOTP enter no workspace');
  assert.deepEqual(await admitted(sPlain), ['app']);
  console.log('3. host admission passed (multi-role, organization./org., staff without TOTP refused)');

  // ---------------------------------------------------------------- 4. login workspace selector
  const choose = (a: Actor, routed: boolean, mentorIntent = false) => run((tx) => workspaceChoices(tx, at(a, null), { routed, mentorIntent }));
  const routedMulti = await choose(multi, true);
  assert.deepEqual(routedMulti.items.map((i) => i.space), ['judge', 'org']);
  assert.deepEqual(routedMulti.items.map((i) => i.href), [
    'https://judge.hackthedarkhan.xyz/api/sso/start', 'https://org.hackthedarkhan.xyz/api/sso/start']);
  assert.equal(routedMulti.next, null);
  const local = await choose(multi, false);
  assert.deepEqual(local.items.map((i) => i.href), ['/event?role=judge', '/event?role=org']);
  assert(local.items.every((i) => i.host === null));
  const single = await choose(plain.actor, true, true);
  assert.equal(single.items.length, 1);
  assert.equal(single.items[0].href, 'https://app.hackthedarkhan.xyz/api/sso/start?apply=mentor');
  assert.equal(single.items[0].status, 'Бүртгэлийн хүсэлт илгээгээгүй');
  const pending = await choose(noTotpOrganizer.actor, true);
  assert.deepEqual([pending.items.length, pending.next, pending.mfaPending], [0, 'mfa', true]);
  const nothing = await choose(moderator.actor, true);
  assert.deepEqual([nothing.items.length, nothing.next], [0, 'none']);
  assert.equal(workspaceHref('checkin', false), '/event?role=checkin');
  console.log('4. workspace selector lists only entitled spaces, correct hosts and next steps');

  // ---------------------------------------------------------------- 5. builder application
  assert.equal(builderSteps.length, 7);
  const good = { name: 'Туршилт Бат', school: 'Туршилтын сургууль 1', age: '18 хүрээгүй', skill: 'Код', intro: 'Туршилтын сурагч байна', plan: 'Багтай', size: 'M', rules: '1', guardian: '1' };
  for (let step = 0; step < REVIEW; step++) assert.deepEqual(validateBuilderStep(step, good, ['Туршилтын сургууль 1']), {}, 'step ' + step);
  assert(validateBuilderStep(0, { ...good, age: '18 ба түүнээс дээш' }, []).age);
  assert(validateBuilderStep(0, { ...good, school: 'Бусад' }, ['Туршилтын сургууль 1']).school);
  assert(validateBuilderStep(0, { ...good, name: 'Утас 99119911' }, []).name);
  assert(validateBuilderStep(2, { ...good, intro: 'богино' }, []).intro);
  assert(validateBuilderStep(4, { ...good, size: undefined }, []).size);
  assert(validateBuilderStep(5, { ...good, guardian: '' }, []).guardian);
  const payload = builderPayload(good, 1)!;
  assert.deepEqual(Object.keys(payload.answers).sort(), ['intro', 'name', 'plan', 'school', 'size', 'skill'], 'no category, no consent flags in answers');
  assert.equal(payload.adult, false);
  assert.equal(builderPayload({ ...good, skill: 'Бусад' }, 1), null);

  await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_OPEN' }).where(eq(s.eventSettings.eventId, id));
  await run((tx) => updateForm(tx, owner.actor, id, { open: true, policy: 'Synthetic fixture only', policyVersion: 'TEST', questions: [], expectedRevision: 0 }));
  const schools = Array.from({ length: 19 }, (_, i) => 'Туршилтын сургууль ' + (i + 1));
  for (const name of schools) await run((tx) => operate(tx, owner.actor, { action: 'school', name }));
  const students = await Promise.all(Array.from({ length: 152 }, () => person()));
  const apply = (a: Actor, school: string, extra: Partial<typeof good> = {}) =>
    run((tx) => submitApplication(tx, a, id, builderPayload({ ...good, school, ...extra }, 1)!));
  // Concurrent submissions, including the same student twice: one row each, gap-free queue.
  const schoolOf = (i: number) => schools[i % 19];
  const results = await Promise.all([...students.map((p, i) => apply(p.actor, schoolOf(i))), apply(students[0].actor, schoolOf(0))]);
  assert.equal(results[0].userId, results[152].userId);
  assert.equal(results[0].queueNo, results[152].queueNo, 'repeat submission is idempotent');
  const rows = await db.select().from(s.osApplications).where(eq(s.osApplications.eventId, id));
  assert.equal(rows.length, 152);
  assert.deepEqual(rows.map((r) => r.queueNo).sort((x, y) => x! - y!), Array.from({ length: 152 }, (_, i) => i + 1));
  const byQueue = [...rows].sort((x, y) => x.queueNo! - y.queueNo!);
  assert(byQueue.slice(0, 150).every((r) => r.status === 'submitted'));
  assert(byQueue.slice(150).every((r) => r.status === 'waitlist'), 'seats 151–152 wait');
  // One application per account: a later, different submission returns the original row unchanged.
  const repeat = await apply(students[0].actor, schoolOf(1), { intro: 'Өөр танилцуулга бичлээ' });
  assert.deepEqual([repeat.queueNo, repeat.answers.school, repeat.answers.intro], [results[0].queueNo, schoolOf(0), good.intro]);
  const ninth = await person();
  // Queue order is concurrent; take a school whose eight places all sit inside the first 150.
  const fullSchool = schools.find((name) => byQueue.filter((r) => r.answers.school === name).every((r) => r.status === 'submitted'))!;
  assert.equal((await apply(ninth.actor, fullSchool)).status, 'waitlist', 'a ninth student from one school waits');
  const adult = await person();
  await assert.rejects(run((tx) => submitApplication(tx, adult.actor, id, { ...payload, adult: true })), { status: 400 });
  await assert.rejects(apply(judge.actor, schools[1]), status(403));
  await assert.rejects(apply((await person()).actor, 'Бүртгэлгүй сургууль'), { status: 400 });
  console.log('5. builder application: steps, payload, 152 concurrent + duplicate, waitlist, school queue, adult/staff refusals passed');

  // ---------------------------------------------------------------- 6. tickets only for confirmed seats
  const schoolA = byQueue.filter((r) => r.answers.school === fullSchool);
  const studentById = new Map(students.map((p) => [p.user.id, p.actor]));
  const first = studentById.get(schoolA[0].userId)!;
  await assert.rejects(run((tx) => myTicket(tx, at(first, 'app'), id, true)), status(403), 'submitted: no ticket');
  await assert.rejects(run((tx) => reviewApplication(tx, owner.actor, id, { userId: first.id, status: 'accepted' })), status(403), 'acceptance needs verification');
  await assert.rejects(run((tx) => myTicket(tx, first, id, true)), status(403));
  for (const r of schoolA) await run((tx) => reviewApplication(tx, owner.actor, id, { userId: r.userId, status: 'accepted', verified: true }));
  await assert.rejects(run((tx) => reviewApplication(tx, owner.actor, id, { userId: ninth.user.id, status: 'accepted', verified: true })), { status: 409 });
  const waiting = byQueue[151];
  await assert.rejects(run((tx) => myTicket(tx, studentById.get(waiting.userId)!, id, true)), status(403), 'waitlisted: no ticket');
  await db.update(s.eventSettings).set({ lifecycle: 'EVENT_LIVE' }).where(eq(s.eventSettings.eventId, id));
  const tickets = [];
  for (const r of schoolA) tickets.push((await run((tx) => myTicket(tx, studentById.get(r.userId)!, id, true)))!);
  const again = await run((tx) => myTicket(tx, first, id, true));
  assert.equal(again!.token, tickets[0].token, 'one ticket per confirmed seat');
  assert.equal((await db.select().from(s.osTickets)).length, 8);
  console.log('6. tickets issued only after verified acceptance; one per seat; waitlist/submitted refused');

  // ---------------------------------------------------------------- 7. check-in states
  const desk7 = at(volunteer.actor, 'checkin');
  const scan = (token: string, direction: 'in' | 'out', who: Actor = desk7) => run((tx) => checkinScan(tx, who, token, direction));
  assert.equal(checkinScanInput.parse({ token: ' htd-abcd-efgh-jkmn ', direction: 'in' }).token, 'HTD-ABCD-EFGH-JKMN');
  assert(!checkinScanInput.safeParse({ token: 'HTD-123', direction: 'in' }).success);
  const [t0, t1, t2] = tickets.map((t) => t.token);
  assert.equal((await scan('HTD-ZZZZ-ZZZZ-ZZZZ', 'in')).state, 'invalid');
  assert.equal((await scan(t0, 'out')).state, 'not_checked_in');
  const inResult = await scan(t0, 'in');
  assert.equal(inResult.state, 'checked_in');
  assert.equal(inResult.name, 'Туршилт Бат');
  assert.equal((await scan(t0, 'in')).state, 'already_in');
  const outResult = await scan(t0, 'out');
  assert.deepEqual([outResult.state, outResult.minor], ['checked_out', true]);
  assert.equal((await scan(t0, 'out')).state, 'already_out');
  assert.equal((await scan(t0, 'in')).state, 're_entry');
  await scan(t1, 'in');
  await scan(t2, 'in');
  await scan(t2, 'out');
  // A seat withdrawn after ticketing no longer admits.
  await run((tx) => reviewApplication(tx, owner.actor, id, { userId: schoolA[3].userId, status: 'waitlist' }));
  assert.equal((await scan(tickets[3].token, 'in')).state, 'not_accepted');
  // Same semantics as scanTicket: an organizer API path still refuses re-scans of a withdrawn seat.
  await assert.rejects(run((tx) => scanTicket(tx, volunteer.actor, id, tickets[3].token, 'in')), status(404));
  const board = await run((tx) => checkinBoard(tx, desk7));
  assert.deepEqual([board.live, board.tickets, board.onSite, board.checkedOut, board.notArrived], [true, 8, 2, 1, 5]);
  assert(board.recent.length >= 6 && board.recent.every((r) => Object.keys(r).sort().join() === 'at,kind,name'));
  assert(board.recent.some((r) => r.kind === 're_entry') && board.recent.some((r) => r.kind === 'out'));
  assert(!JSON.stringify(board).includes('@'), 'no contact data on the operator board');
  // Isolation: only volunteers, only in the checkin space.
  await assert.rejects(scan(t1, 'in', at(volunteer.actor, 'app')), status(403));
  await assert.rejects(scan(t1, 'in', at(multi, 'checkin')), status(403));
  await assert.rejects(scan(t1, 'in', at(owner.actor, 'org')), status(403));
  await assert.rejects(run((tx) => checkinBoard(tx, at(multi, 'org'))), status(403));
  await assert.rejects(run((tx) => checkinBoard(tx, at(sponsor.actor, 'sponsor'))), status(403));
  const audit = await db.select({ n: sql<number>`count(*)::int` }).from(s.osAudit)
    .where(and(eq(s.osAudit.eventId, id), sql`${s.osAudit.action} in ('ticket_checked_in','ticket_checked_out','ticket_reentered')`));
  assert.equal(audit[0].n, 6, 'every change audited once; repeats are not');
  await db.update(s.eventSettings).set({ lifecycle: 'EVENT_COMPLETED' }).where(eq(s.eventSettings.eventId, id));
  await assert.rejects(scan(t1, 'out'), { status: 409 });
  console.log('7. check-in: invalid, not checked in, in, already in, out (minor), already out, re-entry, not accepted, board, isolation');

  console.log('test-access: all checks passed');
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
