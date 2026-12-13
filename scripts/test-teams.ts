// Teams + mentors regression (work package `teams`). Disposable, empty local PostgreSQL `htd_teams` only.
// Synthetic fixtures only (@fixture.test, «Туршилт»). Run:
// DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_teams HTD_ENROLLMENT=local-test node --import tsx scripts/test-teams.ts
import assert from 'node:assert/strict';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id, skills } from '../src/lib/darkhan';
import { teamsAction } from '../src/lib/teams-contract';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import type { Actor } from '../src/server/os-access';
import { createTeam, answerInvite } from '../src/server/os-projects';
import { operate } from '../src/server/darkhan-operations';
import { builderView, mentorView, orgView, planView, teamsAct } from '../src/server/darkhan-teams';
import { listMessages, moderate, report, sendMessage } from '../src/server/os-chat';
import { planMentors, recommendStudents, recommendTeams, type PlanMentor, type PlanTeam, type TeamCard } from '../src/server/team-match';
import type { TeamsAction } from '../src/lib/teams-contract';

const dbRule = (re: RegExp) => (e: unknown) => {
  const err = e as { message?: string; cause?: { message?: string } };
  return re.test(String(err.cause?.message ?? '') + ' ' + String(err.message ?? ''));
};
const shuffle = <T>(list: readonly T[], seed: number) => {
  const out = list.slice();
  let x = seed;
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

function pure() {
  const teams: TeamCard[] = [
    { id: 't-c', category: 'engineering', present: ['Код'], wanted: [], size: 2, max: 4 },
    { id: 't-a', category: 'engineering', present: ['Код', 'Дизайн'], wanted: ['Электроник'], size: 3, max: 4 },
    { id: 't-b', category: 'digital', present: ['Электроник'], wanted: [], size: 1, max: 4 },
    { id: 't-d', category: null, present: ['Судалгаа'], wanted: [], size: 1, max: 4 },
    { id: 't-full', category: 'engineering', present: ['Код'], wanted: ['Электроник'], size: 4, max: 4 },
  ];
  const first = recommendTeams({ skill: 'Электроник' }, teams);
  for (let seed = 1; seed < 20; seed++) assert.deepEqual(recommendTeams({ skill: 'Электроник' }, shuffle(teams, seed)), first);
  // Wanted + missing + core (6) beats missing + core (3); t-b already has the skill; t-d (2) tie-breaks by size; full excluded.
  assert.deepEqual(first.map((p) => p.item.id), ['t-a', 't-c', 't-d']);
  assert(first[0].reasons.includes('Энэ багт Электроник дутуу'));
  assert(!first.some((p) => p.item.id === 't-full' || p.item.id === 't-b'));
  // Equal score → fewer members → id order.
  const tie: TeamCard[] = [
    { id: 'z', category: null, present: [], wanted: [], size: 2, max: 4 },
    { id: 'y', category: null, present: [], wanted: [], size: 1, max: 4 },
    { id: 'x', category: null, present: [], wanted: [], size: 2, max: 4 },
  ];
  assert.deepEqual(recommendTeams({ skill: 'AI' }, tie).map((p) => p.item.id), ['y', 'x', 'z']);
  const seekers = [
    { id: 's3', skill: 'Код', order: 3 },
    { id: 's1', skill: 'Электроник', order: 9 },
    { id: 's2', skill: 'Электроник', order: 2 },
    { id: 's4', skill: 'Илтгэл', order: 1 },
  ];
  const picks = recommendStudents(teams[1], seekers);
  assert.deepEqual(picks.map((p) => p.item.id), ['s2', 's1', 's4']);
  assert(picks[0].reasons.includes('Танай багт Электроник дутуу'));
  for (let seed = 1; seed < 10; seed++) assert.deepEqual(recommendStudents(teams[1], shuffle(seekers, seed)), picks);
  assert.deepEqual(recommendStudents(teams[4], seekers), []);

  const mentors: PlanMentor[] = Array.from({ length: 25 }, (_, i) => ({
    id: 'm' + String(i).padStart(2, '0'),
    skills: [skills[i % skills.length]],
    categories: i % 4 === 0 ? ['engineering'] : [],
  }));
  const planTeams: PlanTeam[] = Array.from({ length: 45 }, (_, i) => ({
    id: 'team' + String(i).padStart(2, '0'),
    rank: i,
    category: (['digital', 'engineering', 'open', null] as const)[i % 4],
    present: [skills[(i + 1) % skills.length]],
    wanted: i % 3 === 0 ? [skills[i % skills.length]] : [],
    current: i === 0 ? 'm07' : i === 1 ? 'm24' : null,
    pinned: i === 0,
    hold: i === 2,
  }));
  const plan = planMentors({ teams: planTeams, mentors });
  for (let seed = 1; seed < 10; seed++)
    assert.deepEqual(planMentors({ teams: shuffle(planTeams, seed), mentors: shuffle(mentors, seed + 7) }), plan);
  const used = new Set([...plan.pairs.map((p) => p.mentorId), ...plan.pinned.map((p) => p.mentorId)]);
  assert(used.size <= 20, 'at most 20 mentors');
  assert(Object.values(plan.load).every((n) => n <= 2), 'at most two teams per mentor');
  assert.deepEqual(plan.pinned, [{ teamId: 'team00', mentorId: 'm07' }]);
  assert.deepEqual(plan.held, ['team02']);
  // 45 teams, 1 held, capacity 20 × 2 = 40 slots → 4 teams uncovered, reported.
  assert.equal(plan.pairs.length + plan.pinned.length, 40);
  assert.equal(plan.uncovered.length, 4);
  assert(plan.pairs.every((p) => p.reasons.length > 0));
  // Equal expertise: idle mentors are preferred (0/1 load) before anyone gets a second team.
  const plain = mentors.map((m) => ({ ...m, skills: [], categories: [] }));
  const light = planMentors({ teams: planTeams.slice(3, 13), mentors: plain });
  assert.equal(Object.keys(light.load).length, 10);
  assert(Object.values(light.load).every((n) => n === 1));
  // Expertise counts: an engineering team wanting Электроник gets the electronics + engineering mentor.
  const expert = planMentors({
    teams: [{ id: 'eng', rank: 0, category: 'engineering', present: ['Код'], wanted: ['Электроник'], current: null, pinned: false, hold: false }],
    mentors: [
      { id: 'a', skills: ['Код'], categories: [] },
      { id: 'b', skills: ['Электроник'], categories: ['engineering'] },
      { id: 'c', skills: ['Дизайн'], categories: ['open'] },
    ],
  });
  assert.equal(expert.pairs[0].mentorId, 'b');
  assert(expert.pairs[0].reasons.some((x) => x.includes('Электроник')));
  console.log('pure: recommendation determinism/order/reasons and mentor plan (20 pool, ≤2, pinned, held, uncovered) passed');
}

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/htd_teams');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  pure();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  const migration = drizzle(pool);
  await migrate(migration, { migrationsFolder: 'drizzle' });
  await migrate(migration, { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const act = (a: Actor, input: TeamsAction) => run((tx) => teamsAct(tx, a, teamsAction.parse(input)));
  for (const table of ['os_team_profiles', 'os_team_seekers', 'os_team_suggestions', 'os_team_suggestion_members', 'os_mentor_focus']) {
    const row = (await db.execute(sql`select relrowsecurity from pg_class where relname = ${table}`)).rows[0] as { relrowsecurity: boolean };
    assert.equal(row.relrowsecurity, true, table + ' RLS');
  }

  const users = await db
    .insert(s.users)
    .values(
      Array.from({ length: 160 }, (_, i) => ({
        email: 'teams' + i + '@fixture.test',
        passwordHash: 'fixture',
        emailVerifiedAt: new Date(),
        totpEnabledAt: new Date(),
      })),
    )
    .returning();
  const actors: Actor[] = users.map((u) => ({ id: u.id, founder: false, mfa: true, grants: [] }));
  const students = actors.slice(0, 130);
  const mentors = actors.slice(130, 152);
  const [organizer, sponsor, judge, outsider] = actors.slice(152, 156);
  const grant = async (a: Actor, role: 'organizer' | 'sponsor' | 'judge' | 'mentor') => {
    await db.insert(s.scopedRoleGrants).values({ userId: a.id, eventId: id, role });
    a.grants = await db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, a.id));
  };
  await grant(organizer, 'organizer');
  await grant(sponsor, 'sponsor');
  await grant(judge, 'judge');
  for (const [i, a] of mentors.entries()) {
    await grant(a, 'mentor');
    await db.insert(s.userProfiles).values({ userId: a.id, displayName: 'Туршилт ментор ' + (i + 1) }).onConflictDoNothing();
    await db.insert(s.osMentorIntake).values({
      eventId: id,
      userId: a.id,
      seat: i < 20 ? i + 1 : null,
      expertise: [skills[i % skills.length]],
      bio: 'Туршилтын зөвлөх',
      policyVersion: 'TEST',
      adultConfirmed: true,
    });
    await db.insert(s.osMentors).values({ eventId: id, mentorId: a.id, bio: 'Туршилтын зөвлөх', expertise: [skills[i % skills.length]] });
  }
  // Accepted synthetic builders: 17 schools × ≤8; every third student opted in through the plan answer.
  const plan = (i: number) => (i % 3 === 0 ? 'Баг хайж байна' : 'Ганцаараа');
  for (const [i, a] of students.entries())
    await db.insert(s.osApplications).values({
      eventId: id,
      userId: a.id,
      status: 'accepted',
      revision: 1,
      queueNo: i + 1,
      adult: false,
      verifiedAt: new Date(),
      answers: { name: 'Туршилт ' + (i + 1), school: 'Туршилт сургууль ' + (i % 17), skill: skills[i % skills.length], intro: 'Туршилтын сурагч', plan: plan(i) },
      questions: [],
      policyVersion: 'TEST',
      acceptedPolicy: 'x',
    });
  // `outsider` has an application that is not accepted.
  await db.insert(s.osApplications).values({
    eventId: id, userId: outsider.id, status: 'submitted', revision: 1, queueNo: 999, adult: false,
    answers: { name: 'Туршилт', school: 'Туршилт сургууль 1', skill: 'Код', intro: 'Туршилтын сурагч', plan: 'Баг хайж байна' },
    questions: [], policyVersion: 'TEST', acceptedPolicy: 'x',
  });
  await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_CLOSED' }).where(eq(s.eventSettings.eventId, id));
  const used = new Set<string>();
  const take = (pred: (i: number) => boolean) => {
    const i = students.findIndex((a, k) => !used.has(a.id) && pred(k));
    assert(i >= 0);
    used.add(students[i].id);
    return students[i];
  };
  const optedIn = (skill?: string) => take((k) => k % 3 === 0 && (!skill || skills[k % skills.length] === skill));
  const notOpted = () => take((k) => k % 3 !== 0);

  // ── Role denials ──
  for (const a of [sponsor, judge, outsider, mentors[0]]) {
    await assert.rejects(run((tx) => builderView(tx, a)), { status: 403 });
    await assert.rejects(run((tx) => orgView(tx, a)), { status: 403 });
    await assert.rejects(run((tx) => planView(tx, a)), { status: 403 });
    await assert.rejects(act(a, { action: 'suggest', name: 'Туршилт баг', category: null, members: [students[0].id, students[3].id] }), {
      status: 403,
    });
    await assert.rejects(act(a, { action: 'apply', fingerprint: '0'.repeat(32) }), { status: 403 });
  }
  for (const a of [sponsor, judge, students[0], organizer]) await assert.rejects(run((tx) => mentorView(tx, a)), { status: 403 });
  await assert.rejects(run((tx) => orgView(tx, students[0])), { status: 403 });
  await assert.rejects(act(mentors[20], { action: 'focus', categories: ['digital'] }), { status: 403 }); // no seat
  console.log('sponsor, judge, non-accepted, unseated mentor and student denials passed');

  // ── Opt-in visibility and consent before join ──
  const captain = notOpted();
  const team = await run((tx) => createTeam(tx, captain, id, { name: 'Туршилт Сар', recruiting: true }));
  const seekerA = optedIn('Судалгаа');
  const hiddenB = notOpted();
  const candidates = async () => {
    const v = await run((tx) => builderView(tx, captain));
    assert(v.mine);
    return v.mine.candidates.map((c) => c.userId);
  };
  assert((await candidates()).includes(seekerA.id));
  assert(!(await candidates()).includes(hiddenB.id));
  await assert.rejects(act(captain, { action: 'invite', userId: hiddenB.id }), { status: 404 });
  await act(hiddenB, { action: 'visible', visible: true });
  assert((await candidates()).includes(hiddenB.id));
  await act(seekerA, { action: 'visible', visible: false });
  assert(!(await candidates()).includes(seekerA.id));
  assert(!(await run((tx) => orgView(tx, organizer))).seekers.some((x) => x.userId === seekerA.id));
  await act(seekerA, { action: 'visible', visible: true });
  const capView = await run((tx) => builderView(tx, captain));
  const raw = JSON.stringify(capView);
  assert(!raw.includes('Туршилт сургууль') && !/"name":"Туршилт \d/.test(raw) && !raw.includes('@fixture.test'), 'no schools, names or contacts');
  const recA = capView.mine!.candidates.find((c) => c.userId === seekerA.id)!;
  assert(recA.reasons.includes('Танай багт Судалгаа дутуу'));
  // Captain invites; the student is not a member until they accept.
  const sent = await act(captain, { action: 'invite', userId: seekerA.id });
  const again = await act(captain, { action: 'invite', userId: seekerA.id });
  assert.deepEqual(sent, again);
  const memberOf = async (a: Actor) =>
    (await db.select().from(s.osTeamMembers).where(eq(s.osTeamMembers.userId, a.id)))[0]?.teamId ?? null;
  assert.equal(await memberOf(seekerA), null);
  const studentView = await run((tx) => builderView(tx, seekerA));
  assert(!studentView.mine && studentView.discover.some((t) => t.id === team.id));
  assert(!JSON.stringify(studentView).includes('Туршилт сургууль'));
  await run((tx) => answerInvite(tx, seekerA, id, { invitationId: (sent as { id: string }).id, accept: true }));
  assert.equal(await memberOf(seekerA), team.id);
  // Join request: student asks, captain approves (creates an invitation), the student's own acceptance is last.
  const requester = notOpted();
  await run((tx) => operate(tx, requester, { action: 'request', teamId: team.id }));
  const [req] = await db.select().from(s.osRequests).where(eq(s.osRequests.userId, requester.id));
  await assert.rejects(run((tx) => operate(tx, seekerA, { action: 'respond', id: req.id, accept: true })), { status: 403 });
  await run((tx) => operate(tx, captain, { action: 'respond', id: req.id, accept: true }));
  assert.equal(await memberOf(requester), null, 'approval alone does not join');
  const [reqInvite] = await db.select().from(s.osTeamInvites).where(eq(s.osTeamInvites.userId, requester.id));
  assert.equal(reqInvite.state, 'pending');
  await run((tx) => answerInvite(tx, requester, id, { invitationId: reqInvite.id, accept: true }));
  assert.equal(await memberOf(requester), team.id);
  // Withdraw own request; withdraw a sent invite; members who are not captain cannot invite.
  const wanderer = notOpted();
  await run((tx) => operate(tx, wanderer, { action: 'request', teamId: team.id }));
  await act(wanderer, { action: 'unrequest', teamId: team.id });
  await assert.rejects(act(wanderer, { action: 'unrequest', teamId: team.id }), { status: 404 });
  const later = optedIn();
  const pending = (await act(captain, { action: 'invite', userId: later.id })) as { id: string };
  await assert.rejects(act(seekerA, { action: 'invite', userId: later.id }), { status: 403 });
  await act(captain, { action: 'uninvite', invitationId: pending.id });
  await assert.rejects(run((tx) => answerInvite(tx, later, id, { invitationId: pending.id, accept: true })), { status: 404 });
  // Captain profile: wanted skills + planned category drive discovery.
  await act(captain, { action: 'profile', wanted: ['Илтгэл', 'AI'], category: 'digital', recruiting: true });
  await assert.rejects(act(seekerA, { action: 'profile', wanted: [], category: null, recruiting: false }), { status: 403 });
  const seen = (await run((tx) => builderView(tx, later))).discover.find((t) => t.id === team.id)!;
  assert.deepEqual(seen.wanted, ['Илтгэл', 'AI']);
  assert.equal(seen.category, 'digital');
  assert.equal(seen.size, 3);
  console.log('opt-in visibility, privacy, captain invite, approved request + student confirmation, withdrawals passed');

  // ── 4-member cap under concurrency ──
  const racers = [optedIn(), optedIn()];
  const invites = [];
  for (const a of racers) invites.push((await act(captain, { action: 'invite', userId: a.id })) as { id: string });
  const raced = await Promise.allSettled(
    racers.map((a, i) => run((tx) => answerInvite(tx, a, id, { invitationId: invites[i].id, accept: true }))),
  );
  assert.equal(raced.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal((await db.select().from(s.osTeamMembers).where(eq(s.osTeamMembers.teamId, team.id))).length, 4);
  await assert.rejects(
    db.execute(sql`insert into os_team_members(event_id,team_id,user_id) values (${id},${team.id},${later.id})`),
    dbRule(/htd_rule: team_full/),
  );
  await assert.rejects(act(captain, { action: 'invite', userId: later.id }), { code: 'team_full' });
  console.log('4-member cap under concurrency (server + database) passed');

  // ── Organizer-suggested teams ──
  const trio = [optedIn(), optedIn(), optedIn()];
  await assert.rejects(act(students[1], { action: 'suggest', name: 'Туршилт Од', category: 'open', members: trio.map((a) => a.id) }), {
    status: 403,
  });
  await assert.rejects(
    act(organizer, { action: 'suggest', name: 'Туршилт Од', category: 'open', members: [trio[0].id, notOpted().id] }),
    { code: 'member_unavailable' },
  );
  await assert.rejects(
    act(organizer, { action: 'suggest', name: 'Туршилт Сар', category: 'open', members: trio.map((a) => a.id) }),
    { code: 'team_name' },
  );
  const star = (await act(organizer, { action: 'suggest', name: 'Туршилт Од', category: 'open', members: trio.map((a) => a.id) })) as {
    id: string;
  };
  await assert.rejects(
    act(organizer, { action: 'suggest', name: 'Туршилт Үүл', category: null, members: [trio[0].id, optedIn().id] }),
    { code: 'member_unavailable' },
  );
  const sv = await run((tx) => builderView(tx, trio[1]));
  assert.equal(sv.suggestions[0].id, star.id);
  assert(!JSON.stringify(sv.suggestions).includes('Туршилт 1'), 'students see queue numbers, not names');
  await assert.rejects(act(sponsor, { action: 'answer', suggestionId: star.id, accept: true }), { status: 403 });
  await assert.rejects(act(captain, { action: 'answer', suggestionId: star.id, accept: true }), { status: 404 });
  assert.deepEqual(await act(trio[0], { action: 'answer', suggestionId: star.id, accept: true }), { state: 'pending' });
  assert.deepEqual(await act(trio[1], { action: 'answer', suggestionId: star.id, accept: true }), { state: 'pending' });
  for (const a of trio) assert.equal(await memberOf(a), null);
  const formed = (await act(trio[2], { action: 'answer', suggestionId: star.id, accept: true })) as { state: string; teamId: string };
  assert.equal(formed.state, 'formed');
  for (const a of trio) assert.equal(await memberOf(a), formed.teamId);
  const [starTeam] = await db.select().from(s.osTeams).where(eq(s.osTeams.id, formed.teamId));
  assert.equal(starTeam.captainId, trio[0].id);
  assert.deepEqual(await act(trio[2], { action: 'answer', suggestionId: star.id, accept: true }), { state: 'formed' });
  await assert.rejects(act(trio[2], { action: 'answer', suggestionId: star.id, accept: false }), { code: 'suggestion_closed' });
  // The last two acceptances race: the team forms exactly once.
  const pair = [optedIn(), optedIn()];
  const moon = (await act(organizer, { action: 'suggest', name: 'Туршилт Сарны', category: 'digital', members: pair.map((a) => a.id) })) as {
    id: string;
  };
  const accepts = await Promise.all(pair.map((a) => act(a, { action: 'answer', suggestionId: moon.id, accept: true })));
  assert.equal(accepts.filter((x) => (x as { state: string }).state === 'formed').length, 1);
  assert.equal((await db.select().from(s.osTeams).where(eq(s.osTeams.name, 'Туршилт Сарны'))).length, 1);
  // A member who joined another team meanwhile: the suggestion is cancelled instead of forming.
  const [gone, stay] = [optedIn(), optedIn()];
  const rain = (await act(organizer, { action: 'suggest', name: 'Туршилт Бороо', category: null, members: [gone.id, stay.id] })) as { id: string };
  await act(gone, { action: 'answer', suggestionId: rain.id, accept: true });
  const own = await run((tx) => createTeam(tx, gone, id, { name: 'Туршилт Ганц', recruiting: false }));
  assert.deepEqual(await act(stay, { action: 'answer', suggestionId: rain.id, accept: true }), { state: 'cancelled', reason: 'member_unavailable' });
  assert.equal(await memberOf(stay), null);
  assert.equal(await memberOf(gone), own.id);
  const duo = [optedIn(), optedIn()];
  const cloud = (await act(organizer, { action: 'suggest', name: 'Туршилт Үүл', category: null, members: duo.map((a) => a.id) })) as {
    id: string;
  };
  await act(duo[0], { action: 'answer', suggestionId: cloud.id, accept: true });
  assert.deepEqual(await act(duo[1], { action: 'answer', suggestionId: cloud.id, accept: false }), { state: 'cancelled', reason: 'declined' });
  for (const a of duo) assert.equal(await memberOf(a), null);
  assert.equal((await db.select().from(s.osTeams).where(sql`lower(name) = lower('Туршилт Үүл')`)).length, 0);
  const withdrawn = (await act(organizer, { action: 'suggest', name: 'Туршилт Салхи', category: null, members: duo.map((a) => a.id) })) as {
    id: string;
  };
  await act(organizer, { action: 'withdraw', suggestionId: withdrawn.id });
  await assert.rejects(act(duo[0], { action: 'answer', suggestionId: withdrawn.id, accept: true }), { code: 'suggestion_closed' });
  const actions = (await db.select().from(s.osAudit)).map((x) => x.action);
  for (const a of ['team_suggested', 'team_suggestion_accepted', 'team_suggestion_formed', 'team_suggestion_declined', 'team_suggestion_cancelled'])
    assert(actions.includes(a), a);
  console.log('organizer suggestions: all-accept forms, one decline cancels, withdraw, eligibility, audit passed');

  // ── Supervised team channels ──
  const channel = ((await act(seekerA, { action: 'channel' })) as { channelId: string }).channelId;
  assert.equal(((await act(captain, { action: 'channel', teamId: team.id })) as { channelId: string }).channelId, channel);
  await assert.rejects(act(trio[0], { action: 'channel', teamId: team.id }), { status: 404 });
  const [guide] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, team.id));
  assert(guide, 'automatic mentor on team creation');
  const teamMentorActor = mentors.find((a) => a.id === guide.mentorId)!;
  const otherMentor = mentors.find((a, i) => i < 20 && a.id !== guide.mentorId)!;
  const say = (a: Actor, text: string) => run((tx) => sendMessage(tx, a, { channelId: channel, text, mentions: [] }));
  const first = await say(seekerA, 'Сайн уу, баг аа');
  await say(teamMentorActor, 'Ментор байна, асуух зүйл байвал энд бичээрэй');
  assert.equal((await run((tx) => listMessages(tx, organizer, channel))).items.length, 2);
  for (const a of [trio[0], otherMentor, sponsor, judge, outsider]) {
    await assert.rejects(run((tx) => listMessages(tx, a, channel)), { status: 404 });
    await assert.rejects(say(a, 'гаднаас'), { status: 404 });
  }
  await assert.rejects(run((tx) => moderate(tx, seekerA, { channelId: channel, action: 'hide', messageId: first.id })), { status: 404 });
  await assert.rejects(run((tx) => moderate(tx, teamMentorActor, { channelId: channel, action: 'hide', messageId: first.id })), {
    status: 404,
  });
  await run((tx) => report(tx, captain, { channelId: channel, messageId: first.id, reason: 'other' }));
  const reports = (await run((tx) => orgView(tx, organizer))).reports;
  assert.equal(reports.length, 1);
  assert.equal(reports[0].authorId, seekerA.id);
  await run((tx) => moderate(tx, organizer, { channelId: channel, action: 'mute', userId: seekerA.id, minutes: 30 }));
  await assert.rejects(say(seekerA, 'дахин'), { code: 'chat_muted' });
  await run((tx) => moderate(tx, organizer, { channelId: channel, action: 'hide', messageId: first.id }));
  assert.equal((await run((tx) => orgView(tx, organizer))).reports.length, 0);
  assert.equal((await run((tx) => listMessages(tx, captain, channel))).items.length, 1);
  const mv = await run((tx) => mentorView(tx, teamMentorActor));
  assert(mv.teams.some((t) => t.id === team.id && t.channelId === channel));
  assert(!JSON.stringify(mv).includes('Туршилт сургууль'));
  assert.equal((await db.select().from(s.osChatChannels).where(eq(s.osChatChannels.teamId, formed.teamId))).length, 1);
  console.log('team channel: members + assigned mentor + organizers, cross-team/other-mentor/sponsor denial, report, mute, hide passed');

  // ── Mentor auto-assign: preview == apply, idempotent, overrides preserved ──
  await act(mentors[3], { action: 'focus', categories: ['open', 'digital'] });
  const preview = await run((tx) => planView(tx, organizer));
  await assert.rejects(act(organizer, { action: 'apply', fingerprint: 'f'.repeat(32) }), { code: 'plan_stale' });
  const applied = (await act(organizer, { action: 'apply', fingerprint: preview.fingerprint })) as { changed: number };
  assert.equal(applied.changed, preview.changes);
  const guidance = async () =>
    Object.fromEntries((await db.select().from(s.osGuidance)).map((g) => [g.teamId, g.mentorId]));
  const now = await guidance();
  for (const p of preview.pairs) assert.equal(now[p.teamId], p.mentorId, 'applied = preview');
  const second = await run((tx) => planView(tx, organizer));
  assert.equal(second.changes, 0);
  assert.equal(((await act(organizer, { action: 'apply', fingerprint: second.fingerprint })) as { changed: number }).changed, 0);
  // Manual override: assign the other mentor by hand, unassign another team; apply preserves both decisions.
  await run((tx) => operate(tx, organizer, { action: 'mentor', teamId: team.id, mentorId: otherMentor.id }));
  await run((tx) => operate(tx, organizer, { action: 'mentor', teamId: formed.teamId, mentorId: null }));
  const p3 = await run((tx) => planView(tx, organizer));
  assert(p3.pinned.some((x) => x.teamId === team.id && x.mentorId === otherMentor.id));
  assert(p3.held.some((x) => x.teamId === formed.teamId));
  await act(organizer, { action: 'apply', fingerprint: p3.fingerprint });
  const after = await guidance();
  assert.equal(after[team.id], otherMentor.id);
  assert.equal(after[formed.teamId], undefined);
  const [manualRow] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, team.id));
  assert.equal(manualRow.manual, true);
  // The old mentor lost access to the channel, the new one gained it.
  await assert.rejects(run((tx) => listMessages(tx, teamMentorActor, channel)), { status: 404 });
  await run((tx) => listMessages(tx, otherMentor, channel));
  await act(organizer, { action: 'release', teamId: formed.teamId });
  const p4 = await run((tx) => planView(tx, organizer));
  assert(p4.pairs.some((x) => x.teamId === formed.teamId));
  await act(organizer, { action: 'apply', fingerprint: p4.fingerprint });
  assert((await guidance())[formed.teamId]);
  const audits = (await db.select().from(s.osAudit)).map((x) => x.action);
  for (const a of ['mentor_plan_applied', 'portal_mentor', 'mentor_override_released', 'mentor_focus_saved']) assert(audits.includes(a), a);
  console.log('mentor auto-assign: stale refusal, preview == apply, idempotent, manual + unassign preserved, release passed');

  // ── 40-team cap under concurrency; 20-mentor pool and ≤2 per mentor ──
  const existing = (await db.select().from(s.osTeams)).length;
  const captains = Array.from({ length: 41 - existing }, () => notOpted());
  const made = await Promise.allSettled(
    captains.map((a, i) => run((tx) => createTeam(tx, a, id, { name: 'Туршилт баг ' + (i + 1), recruiting: false }))),
  );
  assert.equal(made.filter((x) => x.status === 'fulfilled').length, 40 - existing);
  assert.equal(made.filter((x) => x.status === 'rejected' && (x.reason as { code?: string }).code === 'team_limit').length, 1);
  assert.equal((await db.select().from(s.osTeams)).length, 40);
  await assert.rejects(
    db.execute(sql`insert into os_teams(id,event_id,name,recruiting,captain_id) values ('t41',${id},'Туршилт нэмэлт',false,${captains[0].id})`),
    dbRule(/htd_rule: team_limit/),
  );
  const late = [optedIn(), optedIn()];
  await assert.rejects(act(organizer, { action: 'suggest', name: 'Туршилт хожуу', category: null, members: late.map((a) => a.id) }), {
    code: 'team_limit',
  });
  const full = await run((tx) => builderView(tx, late[0]));
  assert.equal(full.formed, 40);
  const final = await guidance();
  const loads = new Map<string, number>();
  for (const m of Object.values(final)) loads.set(m, (loads.get(m) ?? 0) + 1);
  assert.equal(Object.keys(final).length, 40, 'all 40 teams covered by 20 mentors');
  assert(loads.size <= 20 && Math.max(...loads.values()) <= 2);
  assert(!loads.has(mentors[20].id) && !loads.has(mentors[21].id), 'unseated mentors never assigned');
  const coverage = (await run((tx) => orgView(tx, organizer))).coverage;
  assert.equal(coverage.filter((t) => !t.mentorId).length, 0);
  // Server refuses a 21st mentor; the database refuses it too.
  const anyTeam = Object.keys(final).find((t) => t !== team.id)!;
  await assert.rejects(run((tx) => operate(tx, organizer, { action: 'mentor', teamId: anyTeam, mentorId: mentors[20].id })), { status: 403 });
  await db.delete(s.osGuidance).where(eq(s.osGuidance.teamId, anyTeam));
  await assert.rejects(
    db.execute(sql`insert into os_guidance(event_id,team_id,mentor_id) values (${id},${anyTeam},${mentors[21].id})`),
    dbRule(/htd_rule: mentor_pool/),
  );
  // A different mentor that still guides two teams (anyTeam's old mentor now has one).
  const busy = [...loads.entries()].find(([m, n]) => n === 2 && m !== final[anyTeam])![0];
  await assert.rejects(
    db.execute(sql`insert into os_guidance(event_id,team_id,mentor_id) values (${id},${anyTeam},${busy})`),
    dbRule(/htd_rule: mentor_limit/),
  );
  // Concurrent applies stay within the caps and agree.
  const p5 = await run((tx) => planView(tx, organizer));
  assert(p5.pairs.some((x) => x.teamId === anyTeam));
  const both = await Promise.allSettled([1, 2].map(() => act(organizer, { action: 'apply', fingerprint: p5.fingerprint })));
  assert(both.some((x) => x.status === 'fulfilled'));
  for (const x of both) if (x.status === 'rejected') assert.equal((x.reason as { code?: string }).code, 'plan_stale');
  const settled = await guidance();
  assert.equal(Object.keys(settled).length, 40);
  console.log('40-team cap under concurrency, 20-mentor pool and two-team limit (server + database), concurrent apply passed');
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
