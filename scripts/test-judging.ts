// Judging desk + live stage leaderboard regression (package `judging`). Disposable empty local PostgreSQL only.
// DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_judging HTD_ENROLLMENT=local-test node --import tsx scripts/test-judging.ts
import assert from 'node:assert/strict';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id } from '../src/lib/darkhan';
import { boothQuery, matchesWork } from '../src/lib/darkhan-judging';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import type { Actor } from '../src/server/os-access';
import { assignJudge, correct, createRound, judgeWork, pickAwards, publicResults, score, transitionRound } from '../src/server/os-judging';
import {
  applyRoute, coverage, decideTie, declareConflict, excludeEvaluation, previewRoute, recordConflict, searchWork, setJudgeSchool, stageBoard,
} from '../src/server/darkhan-judging';
import { blockingTies, rankTallies, type Tally } from '../src/server/judging-rank';
import type { PublishedRank } from '../src/lib/os-contract';

const DB = 'postgres://agent@127.0.0.1:55583/htd_judging';
const dbRule = (re: RegExp) => (e: unknown) => {
  const err = e as { message?: string; cause?: { message?: string } };
  return re.test(String(err.cause?.message ?? '') + ' ' + String(err.message ?? ''));
};
let checks = 0;
const ok = (label: string) => console.log('✓ ' + label + ' (' + ++checks + ')');

function pureChecks() {
  // Search helpers.
  assert.equal(boothQuery('booth-12'), 12);
  assert.equal(boothQuery('#7'), 7);
  assert.equal(boothQuery('Нар'), null);
  const row = { booth: 3, team: 'Туршилт баг', title: 'Нарны гэрэл' };
  assert(matchesWork('3', row) && matchesWork('booth-3', row) && matchesWork('нарны', row) && matchesWork('туршилт', row));
  assert(!matchesWork('4', row) && !matchesWork('Сар', row));
  // Tie-break order: mean, then student contribution, then functionality; means compared exactly.
  const t = (projectId: string, n: number, total: number, contribution: number, functionality: number, category: Tally['category'] = 'digital'): Tally =>
    ({ projectId, title: projectId, team: projectId, category, n, total, contribution, functionality });
  const plain = rankTallies([
    t('d', 3, 2400, 60, 60), t('a', 3, 2400, 66, 60), t('b', 3, 2400, 60, 66), t('c', 4, 3200, 80, 80),
  ], []);
  // a: higher contribution; b: same contribution, higher functionality; c and d: equal means (80) on every key.
  assert.deepEqual(plain.ranks.map((r) => [r.projectId, r.rank]), [['a', 1], ['b', 2], ['c', 3], ['d', 3]]);
  assert.deepEqual(plain.unresolved, [['c', 'd']]);
  const decided = rankTallies([t('d', 3, 2400, 60, 60), t('c', 4, 3200, 80, 80)], [{ groupKey: 'c,d', ordered: ['d', 'c'] }]);
  assert.deepEqual(decided.ranks.map((r) => [r.projectId, r.rank]), [['d', 1], ['c', 2]]);
  assert.equal(decided.unresolved.length, 0);
  // Unresolved ties block only when they change the selection.
  const ranks = (rows: [string, number, PublishedRank['category']][]): PublishedRank[] =>
    rows.map(([projectId, rank, category]) => ({ projectId, rank, category, title: projectId, team: projectId, score: 0, evaluations: 3 }));
  const expo = ranks([['x', 1, 'digital'], ['y', 2, 'digital'], ['z', 2, 'digital'], ['o', 4, 'open']]);
  assert.equal(blockingTies([['y', 'z']], expo, 'expo', [{ projectId: 'x' }, { projectId: 'y' }, { projectId: 'o' }]).length, 1);
  assert.equal(blockingTies([['x', 'y']], expo, 'expo', [{ projectId: 'x' }, { projectId: 'y' }]).length, 0);
  const fin = ranks([['g', 1, 'digital'], ['h', 1, 'engineering'], ['i', 3, 'open']]);
  assert.equal(blockingTies([['g', 'h']], fin, 'final', pickAwards(fin)).length, 1);
  // Awards: one cash prize per team; the grand winner's category prize passes to the next team in that category;
  // with no other team in that category it is not moved to another category.
  const alone = ranks([['g', 1, 'digital'], ['e1', 2, 'engineering'], ['e2', 3, 'engineering'], ['o1', 4, 'open']]);
  assert.deepEqual(pickAwards(alone).map((a) => [a.award, a.projectId]), [['grand', 'g'], ['engineering', 'e1'], ['open', 'o1']]);
  const next = ranks([['g', 1, 'digital'], ['d2', 2, 'digital'], ['e1', 3, 'engineering'], ['o1', 4, 'open']]);
  assert.deepEqual(pickAwards(next).map((a) => [a.award, a.projectId]), [['grand', 'g'], ['digital', 'd2'], ['engineering', 'e1'], ['open', 'o1']]);
  ok('pure search, tie-break order, blocking ties and award rules');
}

async function main() {
  assert.equal(process.env.DATABASE_URL, DB, 'test-judging only runs against its own htd_judging database');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  pureChecks();
  const pool = new Pool({ connectionString: DB });
  assert.equal((await pool.query("select current_database()")).rows[0].current_database, 'htd_judging');
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);

  // Synthetic accounts: six judges (fixed ids so the reserve is the last by id), organizer, admin, sponsor, mentor, builders.
  const judgeIds = [1, 2, 3, 4, 5, 6].map((n) => '00000000-0000-4000-8000-00000000000' + n);
  const mk = (idv: string | undefined, email: string) => ({ ...(idv ? { id: idv } : {}), email, passwordHash: 'fixture', emailVerifiedAt: new Date(), totpEnabledAt: new Date() });
  const judgeUsers = await db.insert(s.users).values(judgeIds.map((j, i) => mk(j, 'judge' + i + '@fixture.test'))).returning();
  await db.insert(s.userProfiles).values(judgeUsers.map((u, i) => ({ userId: u.id, displayName: 'Туршилт шүүгч ' + (i + 1) })));
  const [orgUser, adminUser, sponsorUser, ...builders] = await db.insert(s.users)
    .values(['org', 'admin', 'sponsor', ...Array.from({ length: 8 }, (_, i) => 'builder' + i)].map((e) => mk(undefined, e + '@fixture.test'))).returning();
  const actor = async (userId: string, role: 'judge' | 'organizer' | 'sponsor' | 'participant' | 'admin', founder = false): Promise<Actor> => {
    if (role !== 'admin') await db.insert(s.scopedRoleGrants).values({ userId, eventId: id, role });
    return { id: userId, founder, mfa: true, grants: await db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, userId)) };
  };
  const judges: Actor[] = [];
  for (const u of judgeUsers) judges.push(await actor(u.id, 'judge'));
  const organizer = await actor(orgUser.id, 'organizer');
  const owner = await actor(adminUser.id, 'admin', true); // founder: publishes results (role.manage)
  const sponsor = await actor(sponsorUser.id, 'sponsor');
  const builder = await actor(builders[0].id, 'participant');
  await db.update(s.eventSettings).set({ lifecycle: 'EVENT_LIVE' }).where(eq(s.eventSettings.eventId, id));

  // Eight teams, booths deliberately out of insertion order. P1 has a student from the judge-1 school; judge 5 mentors P2.
  await db.insert(s.osSchools).values([{ eventId: id, key: 'туршилт сургууль 1', name: 'Туршилт сургууль 1' }, { eventId: id, key: 'туршилт сургууль 2', name: 'Туршилт сургууль 2' }]);
  const cats = ['digital', 'engineering', 'open', 'digital', 'engineering', 'open', 'digital', 'engineering'] as const;
  const booths = [5, 1, 7, 2, 8, 3, 6, 4];
  const P: { project: string; team: string; submission: string; name: string; title: string }[] = [];
  for (let i = 0; i < 8; i++) {
    const name = 'Туршилт баг ' + (i + 1);
    const title = 'Туршилт төсөл ' + (i + 1);
    const [team] = await db.insert(s.osTeams).values({ eventId: id, name, recruiting: false, captainId: builders[i].id }).returning();
    await db.insert(s.osApplications).values({
      eventId: id, userId: builders[i].id, status: 'accepted', revision: 1, queueNo: i + 1, adult: false, verifiedAt: new Date(), questions: [], policyVersion: 'TEST', acceptedPolicy: 'TEST',
      answers: { name: 'Туршилт', school: i === 0 ? 'Туршилт сургууль 1' : 'Туршилт сургууль 2' },
    });
    await db.insert(s.osTeamMembers).values({ eventId: id, teamId: team.id, userId: builders[i].id });
    const [project] = await db.insert(s.osProjects).values({ eventId: id, teamId: team.id, title, summary: 'Туршилт', category: cats[i], booth: booths[i], revision: 1 }).returning();
    const [submission] = await db.insert(s.osSubmissions).values({ projectId: project.id, revision: 1, snapshot: { title, summary: 'Туршилт', category: cats[i] }, submittedBy: builders[i].id }).returning();
    P.push({ project: project.id, team: team.id, submission: submission.id, name, title });
  }
  await db.insert(s.osGuidance).values({ eventId: id, teamId: P[1].team, mentorId: judges[4].id });

  const rubric = [20, 25, 15, 25, 15].map((weight, i) => ({ key: 'c' + i, label: 'Шалгуур ' + (i + 1), weight }));
  const expo = await run((tx) => createRound(tx, owner, id, { name: 'EXPO', minimumJudges: 3, criteria: rubric }));
  assert.equal(expo.scoreScale, 'points');
  ok('new HTD round stores rubric points (scale "points")');

  // Every judging endpoint refuses sponsors and builders; judges cannot manage.
  for (const who of [sponsor, builder]) {
    await assert.rejects(run((tx) => searchWork(tx, who, expo.id, '')), { status: 403 });
    await assert.rejects(run((tx) => judgeWork(tx, who, id, expo.id)), { status: 403 });
    await assert.rejects(run((tx) => coverage(tx, who, expo.id)), { status: 403 });
    await assert.rejects(run((tx) => previewRoute(tx, who, expo.id)), { status: 403 });
    await assert.rejects(run((tx) => applyRoute(tx, who, { action: 'route', roundId: expo.id, signature: 'a'.repeat(64) })), { status: 403 });
    await assert.rejects(run((tx) => recordConflict(tx, who, { action: 'record', judgeId: judges[0].id, teamId: P[0].team, category: 'other', note: '' })), { status: 403 });
    await assert.rejects(run((tx) => setJudgeSchool(tx, who, { action: 'school', judgeId: judges[0].id, schoolKey: null })), { status: 403 });
    await assert.rejects(run((tx) => decideTie(tx, who, { action: 'tie', roundId: expo.id, ordered: [P[0].project, P[1].project], reason: 'Туршилтын шалтгаан' })), { status: 403 });
    await assert.rejects(run((tx) => assignJudge(tx, who, id, { roundId: expo.id, judgeId: judges[0].id, submissionId: P[0].submission })), { status: 403 });
  }
  await assert.rejects(run((tx) => coverage(tx, judges[0], expo.id)), { status: 403 });
  await assert.rejects(run((tx) => previewRoute(tx, judges[0], expo.id)), { status: 403 });
  await assert.rejects(run((tx) => searchWork(tx, organizer, expo.id, '')), { status: 403 });
  ok('sponsor, builder and judge denied the judging management endpoints');

  // Conflicts before routing: private school (judge 1 ↔ P1), recorded family conflict (judge 3 ↔ P3), mentor (judge 5 ↔ P2).
  await run((tx) => setJudgeSchool(tx, organizer, { action: 'school', judgeId: judges[0].id, schoolKey: 'туршилт сургууль 1' }));
  await run((tx) => recordConflict(tx, organizer, { action: 'record', judgeId: judges[2].id, teamId: P[2].team, category: 'family', note: 'Туршилт' }));
  const conflicts = await db.select().from(s.osJudgeConflicts);
  assert.deepEqual(conflicts.map((c) => [c.judgeId, c.teamId, c.category]).sort(),
    [[judges[0].id, P[0].team, 'school'], [judges[2].id, P[2].team, 'family']].sort());
  const forbidden = new Set([judges[0].id + P[0].project, judges[2].id + P[2].project, judges[4].id + P[1].project]);
  await assert.rejects(run((tx) => assignJudge(tx, organizer, id, { roundId: expo.id, judgeId: judges[0].id, submissionId: P[0].submission })), { code: 'conflict' });
  ok('school and recorded conflicts stored; manual assignment refuses them');

  // Automatic route: ≥3 judges per project, ≤5-judge panel, no conflicts, balanced, booth order, deterministic.
  const plan = await run((tx) => previewRoute(tx, organizer, expo.id));
  const again = await run((tx) => previewRoute(tx, organizer, expo.id));
  assert.deepEqual(again, plan);
  assert.deepEqual(plan.proposals.map((p) => p.booth), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(plan.shortfalls.length, 0);
  assert(plan.proposals.every((p) => p.judgeIds.length === 3 && new Set(p.judgeIds).size === 3));
  assert(plan.proposals.every((p) => p.judgeIds.every((j) => !forbidden.has(j + p.projectId))));
  const used = new Set(plan.proposals.flatMap((p) => p.judgeIds));
  assert(used.size <= 5 && !used.has(judges[5].id), 'panel stays at five; the sixth judge is the reserve');
  const loads = [...used].map((j) => plan.proposals.filter((p) => p.judgeIds.includes(j)).length);
  assert(Math.max(...loads) - Math.min(...loads) <= 1, 'balanced load ' + loads);
  assert(plan.routes.every((r) => r.booths.every((b, i, a) => i === 0 || a[i - 1]! <= b!)), 'each route follows booth order');
  await assert.rejects(run((tx) => applyRoute(tx, organizer, { action: 'route', roundId: expo.id, signature: 'f'.repeat(64) })), { code: 'plan_changed' });
  const applied = await run((tx) => applyRoute(tx, organizer, { action: 'route', roundId: expo.id, signature: plan.signature }));
  assert.equal(applied.created, 24);
  assert.equal((await run((tx) => previewRoute(tx, organizer, expo.id))).proposals.length, 0);
  ok('auto-route: coverage 3, panel ≤5, no conflicts, balanced, booth-ordered, deterministic, preview → apply');

  // Search scope: a judge only ever finds their own assignments.
  const rows = await db.select().from(s.osAssignments).where(eq(s.osAssignments.roundId, expo.id));
  const mine = (j: Actor) => rows.filter((r) => r.judgeId === j.id);
  const j1 = judges[1];
  const other = P.find((p) => !mine(j1).some((r) => r.projectId === p.project))!;
  const own = P.find((p) => mine(j1).some((r) => r.projectId === p.project))!;
  const ownBooth = booths[P.indexOf(own)];
  assert.equal((await run((tx) => searchWork(tx, j1, expo.id, ''))).length, mine(j1).length);
  assert.equal((await run((tx) => searchWork(tx, j1, expo.id, other.name))).length, 0);
  assert.equal((await run((tx) => searchWork(tx, j1, expo.id, other.title))).length, 0);
  assert.equal((await run((tx) => searchWork(tx, j1, expo.id, 'booth-' + booths[P.indexOf(other)]))).length, 0);
  for (const q of [own.name, own.title, 'booth-' + ownBooth, String(ownBooth)]) {
    const hit = await run((tx) => searchWork(tx, j1, expo.id, q));
    assert.equal(hit.length, 1, q);
    assert.equal(hit[0].projectId, own.project);
  }
  ok('judge search by booth / project / team returns only own assignments');

  await run((tx) => transitionRound(tx, organizer, id, { roundId: expo.id, state: 'open' }));
  const V = {
    a80: [16, 20, 12, 22, 10], b80: [17, 21, 12, 20, 10], a75: [15, 22, 10, 20, 8], b75: [16, 20, 11, 20, 8], s70: [14, 18, 10, 18, 10], s60: [12, 15, 9, 15, 9],
  };
  const vec = (v: number[]) => Object.fromEntries(v.map((x, i) => ['c' + i, x]));
  const expoVectors = [V.a80, V.a75, V.s70, V.b80, V.b75, V.s70, V.b80, V.s60];

  // Draft: partial, resumable, never counted; bounds enforced per criterion.
  const draftRow = mine(judges[3])[0];
  await assert.rejects(run((tx) => score(tx, judges[3], id, { assignmentId: draftRow.id, values: { c0: 21 }, note: '', finalize: false })), { code: 'invalid_scores' });
  await run((tx) => score(tx, judges[3], id, { assignmentId: draftRow.id, values: { c0: 10, c1: 25 }, note: 'Туршилтын санал', finalize: false }));
  await run((tx) => score(tx, judges[3], id, { assignmentId: draftRow.id, values: { c0: 11, c1: 24 }, note: 'Туршилтын санал', finalize: false }));
  const [resumed] = (await run((tx) => searchWork(tx, judges[3], expo.id, ''))).filter((w) => w.assignmentId === draftRow.id);
  assert.deepEqual(resumed.values, { c0: 11, c1: 24 });
  assert.equal(resumed.lockedAt, null);
  assert.equal(resumed.scale, 'points');
  await assert.rejects(run((tx) => score(tx, judges[3], id, { assignmentId: draftRow.id, values: { c0: 11 }, note: '', finalize: true })), { code: 'invalid_scores' });
  let cov = await run((tx) => coverage(tx, organizer, expo.id));
  const draftProject = cov.projects.find((p) => p.projectId === draftRow.projectId)!;
  assert.equal(draftProject.valid, 0);
  assert(draftProject.evaluations.some((e) => e.state === 'draft' && e.note === 'Туршилтын санал'));
  assert(!cov.standings.some((r) => r.projectId === draftRow.projectId));
  ok('draft saves partial values, resumes, is bounded and not counted');

  // Judge-declared conflict on an assignment → recusal, excluded, reserve route fills the gap.
  const declared = mine(judges[1]).find((r) => r.projectId !== draftRow.projectId)!;
  await assert.rejects(run((tx) => declareConflict(tx, judges[2], { action: 'declare', assignmentId: declared.id, category: 'mentored', note: '' })), { status: 403 });
  await run((tx) => declareConflict(tx, judges[1], { action: 'declare', assignmentId: declared.id, category: 'mentored', note: 'Туршилт' }));
  const [recused] = await db.select().from(s.osAssignments).where(eq(s.osAssignments.id, declared.id));
  assert(recused.recusal?.startsWith('Менторлосон баг'));
  await assert.rejects(run((tx) => score(tx, judges[1], id, { assignmentId: declared.id, values: vec(V.s60), note: '', finalize: true })), { code: 'round_state' });
  const declaredTeam = P.find((p) => p.project === declared.projectId)!;
  cov = await run((tx) => coverage(tx, organizer, expo.id));
  assert.equal(cov.projects.find((p) => p.projectId === declared.projectId)!.needed, 1);
  assert(cov.conflicts.some((c) => c.judgeId === judges[1].id && c.teamId === declaredTeam.team && c.byJudge && c.category === 'mentored'));
  const refill = await run((tx) => previewRoute(tx, organizer, expo.id));
  assert.equal(refill.proposals.length, 1);
  assert.equal(refill.proposals[0].projectId, declared.projectId);
  assert(!refill.proposals[0].judgeIds.includes(judges[1].id));
  await run((tx) => applyRoute(tx, organizer, { action: 'route', roundId: expo.id, signature: refill.signature }));
  await assert.rejects(run((tx) => assignJudge(tx, organizer, id, { roundId: expo.id, judgeId: judges[1].id, submissionId: declaredTeam.submission })));
  ok('declared conflict recuses, is visible to organizers, excluded, and the route assigns a replacement');

  // Confirm locks: every remaining assignment is confirmed with the project vector (the draft is completed too).
  const live = (await db.select().from(s.osAssignments).where(eq(s.osAssignments.roundId, expo.id))).filter((r) => !r.recusal);
  for (const r of live) {
    const v = expoVectors[P.findIndex((p) => p.project === r.projectId)];
    const j = judges.find((x) => x.id === r.judgeId)!;
    await run((tx) => score(tx, j, id, { assignmentId: r.id, values: vec(v), note: '', finalize: true }));
  }
  const lockedRow = live[0];
  await assert.rejects(run((tx) => score(tx, judges.find((x) => x.id === lockedRow.judgeId)!, id, { assignmentId: lockedRow.id, values: vec(V.s60), note: '', finalize: false })), { code: 'round_state' });
  await assert.rejects(db.execute(sql`update os_assignments set values = '{"c0":0}'::jsonb where id = ${lockedRow.id}`), dbRule(/htd_rule: evaluation_locked/));
  ok('confirmed evaluation is locked (server and database)');

  // Partial ≠ zero: an extra judge leaves a partial draft on P8; publication waits, exclusion removes it (not zero).
  const p8 = P[7];
  const p8Conflicts = new Set((await db.select().from(s.osJudgeConflicts).where(eq(s.osJudgeConflicts.teamId, p8.team))).map((c) => c.judgeId));
  const p8Rows = await db.select().from(s.osAssignments).where(and(eq(s.osAssignments.roundId, expo.id), eq(s.osAssignments.projectId, p8.project)));
  const extra = judges.slice(0, 5).find((j) => !p8Rows.some((r) => r.judgeId === j.id) && !forbidden.has(j.id + p8.project) && !p8Conflicts.has(j.id))!;
  const extraRow = await run((tx) => assignJudge(tx, organizer, id, { roundId: expo.id, judgeId: extra.id, submissionId: p8.submission }));
  await run((tx) => score(tx, extra, id, { assignmentId: extraRow.id, values: { c0: 5 }, note: '', finalize: false }));
  const publishExpo = () => run((tx) => transitionRound(tx, owner, id, { roundId: expo.id, state: 'published', publicationApproved: true }));
  await assert.rejects(publishExpo(), { code: 'evaluation_pending' });
  await assert.rejects(run((tx) => excludeEvaluation(tx, organizer, { action: 'exclude', assignmentId: lockedRow.id, reason: 'Туршилт' })), { code: 'round_state' });
  await run((tx) => excludeEvaluation(tx, organizer, { action: 'exclude', assignmentId: extraRow.id, reason: 'Дутуу' }));
  ok('incomplete evaluation blocks publication until excluded; never read as zero');

  // Stage board before publication: progress counts only, no names and no scores.
  const before = await stageBoard();
  assert.equal(before.phase, 'judging');
  assert(before.progress && before.progress.completed === before.progress.assigned && before.progress.projects === 8);
  const beforeJson = JSON.stringify(before);
  assert(!/score|mean|values|rank|evaluations/.test(beforeJson));
  assert(P.every((p) => !beforeJson.includes(p.name) && !beforeJson.includes(p.title)));
  ok('stage board before publication shows progress only');

  // Ties: P1 beats P4 on contribution; P2 beats P5 on functionality; P4 = P7 exactly for the second digital place.
  cov = await run((tx) => coverage(tx, organizer, expo.id));
  const at = (i: number) => cov.standings.find((r) => r.projectId === P[i].project)!;
  assert(at(0).rank < at(3).rank && at(1).rank < at(4).rank);
  assert.equal(at(3).rank, at(6).rank);
  assert.equal(at(7).mean, 60);
  const blocking = cov.ties.filter((t) => t.blocking);
  assert.equal(blocking.length, 1);
  assert.deepEqual([...blocking[0].projectIds].sort(), [P[3].project, P[6].project].sort());
  assert(cov.ties.some((t) => !t.blocking && t.projectIds.includes(P[2].project) && t.projectIds.includes(P[5].project)));
  await assert.rejects(publishExpo(), { code: 'tie_unresolved' });
  await assert.rejects(run((tx) => decideTie(tx, organizer, { action: 'tie', roundId: expo.id, ordered: [P[0].project, P[3].project], reason: 'Туршилтын шалтгаан' })), { code: 'not_tied' });
  await run((tx) => decideTie(tx, organizer, { action: 'tie', roundId: expo.id, ordered: [P[6].project, P[3].project], reason: 'Хараат бус шүүгчдийн туршилтын шийдвэр' }));
  await publishExpo();
  const [expoRow] = await db.select().from(s.osRounds).where(eq(s.osRounds.id, expo.id));
  const published = new Map(expoRow.published!.map((r) => [r.projectId, r]));
  assert.equal(published.get(P[7].project)!.score, 6000, 'P8 mean is 60.00, the excluded partial draft is not a zero');
  assert.equal(published.get(P[7].project)!.evaluations, 3);
  assert(published.get(P[6].project)!.rank < published.get(P[3].project)!.rank);
  assert.equal(published.get(P[2].project)!.rank, published.get(P[5].project)!.rank, 'a tie that changes nothing shares a rank');
  const expoPublic = await publicResults(id, expo.id);
  assert(expoPublic.stage === 'expo');
  assert.deepEqual(expoPublic.results!.map((r) => r.title).sort(), [0, 1, 2, 4, 5, 6].map((i) => P[i].title).sort());
  assert(!JSON.stringify(expoPublic).includes('score'));
  await assert.rejects(db.execute(sql`update os_assignments set note = 'x' where id = ${extraRow.id}`), dbRule(/htd_rule: round_published/));
  ok('tie-break order, unresolved-tie refusal, recorded decision, finalists ≤2 per category');

  const mid = await stageBoard();
  assert.equal(mid.phase, 'finalists');
  const midJson = JSON.stringify(mid);
  assert(mid.phase === 'finalists' && mid.finalists.length === 6);
  assert(!/score|mean|evaluations|projectId/.test(midJson));
  assert(!midJson.includes(P[3].name) && !midJson.includes(P[7].name), 'non-finalists stay off the board');
  ok('stage board after EXPO publication: finalists only, no scores');

  // Final: only finalists are routed; grand winner P2 (engineering) → engineering prize to P5; open tie must be decided.
  const final = await run((tx) => createRound(tx, owner, id, { name: 'Финал', stage: 'final', minimumJudges: 3, criteria: rubric }));
  await run((tx) => transitionRound(tx, organizer, id, { roundId: final.id, state: 'open' }));
  const finalPlan = await run((tx) => previewRoute(tx, organizer, final.id));
  assert.deepEqual(finalPlan.proposals.map((p) => p.projectId).sort(), [0, 1, 2, 4, 5, 6].map((i) => P[i].project).sort());
  // Two organizers apply the same preview at once: the event lock serialises them and the second plan is stale.
  const racing = await Promise.allSettled([0, 1].map(() => run((tx) => applyRoute(tx, organizer, { action: 'route', roundId: final.id, signature: finalPlan.signature }))));
  assert.equal(racing.filter((r) => r.status === 'fulfilled').length, 1);
  assert(racing.some((r) => r.status === 'rejected' && (r.reason as { code?: string }).code === 'plan_changed'));
  assert.equal((await db.select().from(s.osAssignments).where(eq(s.osAssignments.roundId, final.id))).length, 18);
  const finalBoard = await stageBoard();
  assert(finalBoard.phase === 'finalists' && finalBoard.progress?.stage === 'final' && finalBoard.progress.completed === 0);
  const finalVectors: Record<number, number[]> = {
    0: [18, 22, 13, 22, 13], 6: [16, 20, 12, 20, 12], 1: [19, 24, 14, 24, 14], 4: [15, 20, 10, 20, 10], 2: [14, 19, 11, 19, 11], 5: [14, 19, 11, 19, 11],
  };
  const finalRows = await db.select().from(s.osAssignments).where(eq(s.osAssignments.roundId, final.id));
  for (const r of finalRows) {
    const i = P.findIndex((p) => p.project === r.projectId);
    await run((tx) => score(tx, judges.find((x) => x.id === r.judgeId)!, id, { assignmentId: r.id, values: vec(finalVectors[i]), note: '', finalize: true }));
  }
  // Audited organizer correction reopens a confirmed score; the judge re-confirms.
  const fix = finalRows[0];
  await run((tx) => correct(tx, organizer, id, { assignmentId: fix.id, reason: 'Туршилтын засвар' }));
  const [reopened] = await db.select().from(s.osAssignments).where(eq(s.osAssignments.id, fix.id));
  assert.equal(reopened.lockedAt, null);
  assert((await db.select().from(s.osAudit).where(and(eq(s.osAudit.action, 'evaluation_reopened'), eq(s.osAudit.subject, fix.id)))).length === 1);
  const fi = P.findIndex((p) => p.project === fix.projectId);
  await run((tx) => score(tx, judges.find((x) => x.id === fix.judgeId)!, id, { assignmentId: fix.id, values: vec(finalVectors[fi]), note: '', finalize: true }));
  const publishFinal = () => run((tx) => transitionRound(tx, owner, id, { roundId: final.id, state: 'published', publicationApproved: true }));
  await assert.rejects(publishFinal(), { code: 'tie_unresolved' });
  await run((tx) => decideTie(tx, organizer, { action: 'tie', roundId: final.id, ordered: [P[5].project, P[2].project], reason: 'Хараат бус шүүгчдийн туршилтын шийдвэр' }));
  await publishFinal();
  const result = await publicResults(id, final.id);
  assert(result.stage === 'final');
  assert.deepEqual(result.awards!.map((a) => [a.award, a.title]), [
    ['grand', P[1].title], ['digital', P[0].title], ['engineering', P[4].title], ['open', P[5].title],
  ]);
  assert.equal(new Set(result.awards!.map((a) => a.team)).size, 4, 'one cash prize per team');
  assert(!JSON.stringify(result).includes('score'));
  ok('final: finalist-only route, correction audit, award transfer within category, tie decision');

  const end = await stageBoard();
  assert(end.phase === 'final' && end.awards.length === 4 && end.ranking.length === 6);
  assert.equal(end.ranking[0].title, P[1].title);
  assert(!/score|mean|evaluations|projectId|values/.test(JSON.stringify(end)));
  ok('stage board after final publication: ranking + awards, no scores');

  // Published rounds are immutable for judges.
  const finalJudge = judges.find((x) => x.id === finalRows[0].judgeId)!;
  await assert.rejects(run((tx) => score(tx, finalJudge, id, { assignmentId: finalRows[0].id, values: vec(V.s60), note: '', finalize: true })), { code: 'round_state' });
  await assert.rejects(run((tx) => declareConflict(tx, finalJudge, { action: 'declare', assignmentId: finalRows[0].id, category: 'other', note: '' })), { code: 'round_state' });
  ok('published round immutable');
  console.log('test-judging: ' + checks + ' groups passed');
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
