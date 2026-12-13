// HTD 2027 judging desk and live stage leaderboard (work package `judging`).
// Builds on os-judging (rounds, rubric, assignment, scoring, publication) and adds: judge search, conflict
// categories, organizer conflict records and private school affiliation, automatic judge routes, exclusion of
// incomplete evaluations, tie decisions, staff-only standings and the public stage board.
//
// Privacy: written feedback (`os_assignments.note`) is visible only to the judge who wrote it and to organizers.
// It is never sent to teams, sponsors, the public results page, the stage board or MCP. Unpublished scores and
// standings are returned only to staff with `judging.manage`; the public board carries counts and published
// names only.
import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { DARKHAN, display } from '@/lib/darkhan';
import { l } from '@/lib/i18n/core';
import { conflictLabels, matchesWork, type JudgeConflictCategory, type judgingAction } from '@/lib/darkhan-judging';
import type { ProjectCategory } from '@/lib/os-contract';
import { getDb, schema as s, type Tx } from './db/client';
import { HttpError, forbidden, notFound } from './http';
import { can, requirePermission, resolveScope, type Actor, type ResolvedScope } from './os-access';
import { assignJudge, eligibleJudge, finalists, judgeWork, pickAwards, pickFinalists, publicResults } from './os-judging';
import { blockingTies, groupKey, rankTallies, tally, type Tally } from './judging-rank';

type Action = z.infer<typeof judgingAction>;
type Round = typeof s.osRounds.$inferSelect;
const busy = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const invalidState = () => busy('round_state', 'Шүүгчийн шатны төлөв тохирохгүй байна.', 'The operation is unavailable in this round state.');
const label = (name: string | null, key: string) => (name && display.safeParse(name).success ? name : '№ ' + key.slice(0, 8));
const scopeOf = (tx: Tx) => resolveScope(tx, { kind: 'event', id: DARKHAN });
const byBooth = (a: { booth: number | null; projectId: string }, b: { booth: number | null; projectId: string }) =>
  (a.booth ?? 1e9) - (b.booth ?? 1e9) || a.projectId.localeCompare(b.projectId);

async function audit(tx: Tx, actor: Actor, scope: ResolvedScope, action: string, subject: string, detail?: string) {
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action, subject, detail });
}
/** Same lock order as os-judging: event settings row, then the round row. */
async function lockEvent(tx: Tx) {
  await tx.select({ id: s.eventSettings.eventId }).from(s.eventSettings).where(eq(s.eventSettings.eventId, DARKHAN)).for('update');
}
async function readRound(tx: Tx, roundId: string, lock = false) {
  const query = tx.select().from(s.osRounds).where(and(eq(s.osRounds.eventId, DARKHAN), eq(s.osRounds.id, roundId)));
  const [round] = lock ? await query.for('update') : await query;
  if (!round) throw notFound();
  return round;
}
async function lockAssignment(tx: Tx, assignmentId: string) {
  const [hit] = await tx.select({ roundId: s.osAssignments.roundId }).from(s.osAssignments)
    .innerJoin(s.osRounds, eq(s.osRounds.id, s.osAssignments.roundId))
    .where(and(eq(s.osRounds.eventId, DARKHAN), eq(s.osAssignments.id, assignmentId)));
  if (!hit) throw notFound();
  const round = await readRound(tx, hit.roundId, true);
  const [assignment] = await tx.select({ a: s.osAssignments, teamId: s.osProjects.teamId }).from(s.osAssignments)
    .innerJoin(s.osProjects, eq(s.osProjects.id, s.osAssignments.projectId))
    .where(eq(s.osAssignments.id, assignmentId)).for('update', { of: s.osAssignments });
  if (!assignment) throw notFound();
  return { round, assignment: assignment.a, teamId: assignment.teamId };
}

/** Active judges (grant, verified email, TOTP, not suspended), ordered by id. */
async function activeJudges(tx: Tx) {
  const rows = await tx.select({ id: s.users.id, name: s.userProfiles.displayName }).from(s.scopedRoleGrants)
    .innerJoin(s.users, eq(s.users.id, s.scopedRoleGrants.userId))
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .where(and(eq(s.scopedRoleGrants.eventId, DARKHAN), eq(s.scopedRoleGrants.role, 'judge'), isNotNull(s.users.totpEnabledAt),
      isNotNull(s.users.emailVerifiedAt), isNull(s.users.disabledAt)))
    .orderBy(asc(s.users.id));
  return rows.map((r) => ({ id: r.id, name: label(r.name, r.id) }));
}

/** Projects judged in a round: every submitted project for EXPO; published EXPO finalists for the final. */
async function roundProjects(tx: Tx, round: Round) {
  const chosen = round.stage === 'final' ? new Set((await finalists(tx, DARKHAN))?.map((f) => f.projectId) ?? []) : null;
  const rows = await tx.select({
    projectId: s.osProjects.id, teamId: s.osProjects.teamId, booth: s.osProjects.booth, category: s.osProjects.category,
    team: s.osTeams.name, submissionId: s.osSubmissions.id, revision: s.osSubmissions.revision, title: sql<string>`${s.osSubmissions.snapshot}->>'title'`,
  }).from(s.osProjects).innerJoin(s.osTeams, eq(s.osTeams.id, s.osProjects.teamId))
    .innerJoin(s.osSubmissions, eq(s.osSubmissions.projectId, s.osProjects.id))
    .where(eq(s.osProjects.eventId, DARKHAN));
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if ((latest.get(row.projectId)?.revision ?? -1) < row.revision) latest.set(row.projectId, row);
  return [...latest.values()].filter((p) => !chosen || chosen.has(p.projectId)).sort(byBooth);
}

/** Every assignment of the round; `eligible` excludes suspended/revoked judges and member/mentor conflicts. */
function roundEvaluations(tx: Tx, roundId: string) {
  return tx.select({
    id: s.osAssignments.id, projectId: s.osAssignments.projectId, judgeId: s.osAssignments.judgeId,
    submissionId: s.osAssignments.submissionId, values: s.osAssignments.values, note: s.osAssignments.note,
    lockedAt: s.osAssignments.lockedAt, recusal: s.osAssignments.recusal,
    eligible: sql<boolean>`coalesce((${eligibleJudge(tx, DARKHAN)}), false)`,
  }).from(s.osAssignments).where(eq(s.osAssignments.roundId, roundId)).orderBy(asc(s.osAssignments.id));
}
type Evaluation = Awaited<ReturnType<typeof roundEvaluations>>[number];
const isValid = (e: Evaluation) => e.eligible && !e.recusal && !!e.lockedAt && !!e.values;
const isOpen = (e: Evaluation) => e.eligible && !e.recusal && !e.lockedAt;

function tallies(round: Round, projects: Awaited<ReturnType<typeof roundProjects>>, evaluations: Evaluation[], minimum = 1): Tally[] {
  return projects.flatMap((p) => {
    const valid = evaluations.filter((e) => e.projectId === p.projectId && isValid(e));
    if (valid.length < minimum) return [];
    return [tally({ projectId: p.projectId, title: p.title, team: p.team, category: p.category as ProjectCategory | null },
      round.scoreScale, round.criteria, valid.map((e) => e.values!))];
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Judge

/** A judge's own assignments filtered by booth ID, project name or team name. Never anyone else's. */
export async function searchWork(tx: Tx, actor: Actor, roundId: string, q: string) {
  const rows = await judgeWork(tx, actor, DARKHAN, roundId);
  return rows.filter((row) => matchesWork(q, { booth: row.booth, team: row.team, title: row.submission?.title }));
}

async function upsertConflict(tx: Tx, judgeId: string, teamId: string, category: JudgeConflictCategory, note: string, by: string, keep = false) {
  const values = { eventId: DARKHAN, judgeId, teamId, category, note, recordedBy: by };
  const query = tx.insert(s.osJudgeConflicts).values(values);
  await (keep ? query.onConflictDoNothing()
    : query.onConflictDoUpdate({ target: [s.osJudgeConflicts.eventId, s.osJudgeConflicts.judgeId, s.osJudgeConflicts.teamId], set: { category, note, recordedBy: by } }));
}
/** Recuses the judge from the team in every unpublished round. Confirmed scores are excluded only by organizers. */
async function recuseTeam(tx: Tx, judgeId: string, teamId: string, reason: string, includeLocked: boolean) {
  const open = tx.select({ id: s.osRounds.id }).from(s.osRounds).where(and(eq(s.osRounds.eventId, DARKHAN), ne(s.osRounds.state, 'published')));
  const projects = tx.select({ id: s.osProjects.id }).from(s.osProjects).where(and(eq(s.osProjects.eventId, DARKHAN), eq(s.osProjects.teamId, teamId)));
  const rows = await tx.update(s.osAssignments).set({ recusal: reason, values: null, note: '', lockedAt: null })
    .where(and(eq(s.osAssignments.judgeId, judgeId), isNull(s.osAssignments.recusal), inArray(s.osAssignments.roundId, open),
      inArray(s.osAssignments.projectId, projects), includeLocked ? undefined : isNull(s.osAssignments.lockedAt)))
    .returning({ id: s.osAssignments.id });
  return rows.length;
}
const reasonText = (category: JudgeConflictCategory, note: string) => conflictLabels[category] + (note ? ' · ' + note : '');

/** Judge declares a conflict on their own assignment: recorded with a category and the judge recuses. */
export async function declareConflict(tx: Tx, actor: Actor, input: Extract<Action, { action: 'declare' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.score', scope);
  await lockEvent(tx);
  const { round, assignment, teamId } = await lockAssignment(tx, input.assignmentId);
  if (assignment.judgeId !== actor.id) throw forbidden();
  // A confirmed score can only be withdrawn through an organizer record (audited).
  if (round.state === 'published' || assignment.lockedAt || assignment.recusal) throw invalidState();
  await upsertConflict(tx, actor.id, teamId, input.category, input.note, actor.id);
  await recuseTeam(tx, actor.id, teamId, reasonText(input.category, input.note), false);
  await audit(tx, actor, scope, 'judge_conflict_declared', assignment.id, input.category);
}

// ---------------------------------------------------------------------------------------------------------------
// Organizer

async function judgeGrant(tx: Tx, judgeId: string) {
  const [grant] = await tx.select({ id: s.scopedRoleGrants.id }).from(s.scopedRoleGrants)
    .where(and(eq(s.scopedRoleGrants.eventId, DARKHAN), eq(s.scopedRoleGrants.role, 'judge'), eq(s.scopedRoleGrants.userId, judgeId)));
  if (!grant) throw notFound();
}

export async function recordConflict(tx: Tx, actor: Actor, input: Extract<Action, { action: 'record' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.manage', scope);
  await lockEvent(tx);
  await judgeGrant(tx, input.judgeId);
  const [team] = await tx.select({ id: s.osTeams.id }).from(s.osTeams).where(and(eq(s.osTeams.eventId, DARKHAN), eq(s.osTeams.id, input.teamId)));
  if (!team) throw notFound();
  await upsertConflict(tx, input.judgeId, team.id, input.category, input.note, actor.id);
  const recused = await recuseTeam(tx, input.judgeId, team.id, reasonText(input.category, input.note), true);
  await audit(tx, actor, scope, 'judge_conflict_recorded', input.judgeId + ':' + team.id, input.category);
  return { recused };
}

/** Private school of a judge. Teams with a member from that school become 'school' conflicts. */
export async function setJudgeSchool(tx: Tx, actor: Actor, input: Extract<Action, { action: 'school' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.manage', scope);
  await lockEvent(tx);
  await judgeGrant(tx, input.judgeId);
  const key = s.osJudgeSchools;
  if (!input.schoolKey) {
    await tx.delete(key).where(and(eq(key.eventId, DARKHAN), eq(key.judgeId, input.judgeId)));
    await audit(tx, actor, scope, 'judge_school_cleared', input.judgeId);
    return { recused: 0 };
  }
  const [school] = await tx.select({ key: s.osSchools.key }).from(s.osSchools)
    .where(and(eq(s.osSchools.eventId, DARKHAN), eq(s.osSchools.key, input.schoolKey)));
  if (!school) throw notFound();
  await tx.insert(key).values({ eventId: DARKHAN, judgeId: input.judgeId, schoolKey: school.key, recordedBy: actor.id })
    .onConflictDoUpdate({ target: [key.eventId, key.judgeId], set: { schoolKey: school.key, recordedBy: actor.id } });
  const teams = await tx.selectDistinct({ teamId: s.osTeamMembers.teamId }).from(s.osTeamMembers)
    .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, DARKHAN), eq(s.osApplications.userId, s.osTeamMembers.userId)))
    .where(and(eq(s.osTeamMembers.eventId, DARKHAN), eq(s.osApplications.schoolKey, school.key)));
  let recused = 0;
  for (const { teamId } of teams) {
    await upsertConflict(tx, input.judgeId, teamId, 'school', '', actor.id, true);
    recused += await recuseTeam(tx, input.judgeId, teamId, conflictLabels.school, true);
  }
  // The school itself is not written to the audit detail.
  await audit(tx, actor, scope, 'judge_school_recorded', input.judgeId, String(teams.length));
  return { recused };
}

/** An unconfirmed evaluation is removed from the panel. It is not counted, and never as zero. */
export async function excludeEvaluation(tx: Tx, actor: Actor, input: Extract<Action, { action: 'exclude' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.manage', scope);
  await lockEvent(tx);
  const { round, assignment } = await lockAssignment(tx, input.assignmentId);
  if (round.state !== 'open' || assignment.lockedAt || assignment.recusal) throw invalidState();
  await tx.update(s.osAssignments).set({ recusal: 'Хасагдсан · ' + input.reason, values: null })
    .where(eq(s.osAssignments.id, assignment.id));
  await audit(tx, actor, scope, 'evaluation_excluded', assignment.id, input.reason);
}

/** Deterministic automatic route (official §10.1). Pure function of the current database state. */
async function routePlan(tx: Tx, round: Round) {
  const projects = await roundProjects(tx, round);
  const judges = await activeJudges(tx);
  const evaluations = await roundEvaluations(tx, round.id);
  const members = await tx.select({ teamId: s.osTeamMembers.teamId, userId: s.osTeamMembers.userId, school: s.osApplications.schoolKey })
    .from(s.osTeamMembers)
    .leftJoin(s.osApplications, and(eq(s.osApplications.eventId, DARKHAN), eq(s.osApplications.userId, s.osTeamMembers.userId)))
    .where(eq(s.osTeamMembers.eventId, DARKHAN));
  const mentors = await tx.select({ teamId: s.osGuidance.teamId, mentorId: s.osGuidance.mentorId }).from(s.osGuidance)
    .where(eq(s.osGuidance.eventId, DARKHAN));
  const declared = new Set((await tx.select({ j: s.osJudgeConflicts.judgeId, t: s.osJudgeConflicts.teamId }).from(s.osJudgeConflicts)
    .where(eq(s.osJudgeConflicts.eventId, DARKHAN))).map((c) => c.j + '|' + c.t));
  const schools = new Map((await tx.select({ j: s.osJudgeSchools.judgeId, k: s.osJudgeSchools.schoolKey }).from(s.osJudgeSchools)
    .where(eq(s.osJudgeSchools.eventId, DARKHAN))).map((r) => [r.j, r.k]));
  const conflicted = (judgeId: string, teamId: string) =>
    declared.has(judgeId + '|' + teamId)
    || mentors.some((m) => m.teamId === teamId && m.mentorId === judgeId)
    || members.some((m) => m.teamId === teamId && (m.userId === judgeId || (!!m.school && m.school === schools.get(judgeId))));

  // The round panel stays at five judges: keep current panel members first, then add others by id.
  const active = new Set(judges.map((j) => j.id));
  const panel = new Set(evaluations.filter((e) => !e.recusal && e.eligible).map((e) => e.judgeId));
  const pool = [...judges.filter((j) => panel.has(j.id)), ...judges.filter((j) => !panel.has(j.id))].slice(0, Math.max(5, panel.size));
  const load = new Map(pool.map((j) => [j.id, evaluations.filter((e) => e.judgeId === j.id && !e.recusal).length]));
  const proposals: { projectId: string; submissionId: string; booth: number | null; team: string; title: string; judgeIds: string[] }[] = [];
  const shortfalls: { projectId: string; booth: number | null; team: string; missing: number }[] = [];
  for (const p of projects) {
    const rows = evaluations.filter((e) => e.projectId === p.projectId);
    const have = rows.filter((e) => !e.recusal && e.eligible && active.has(e.judgeId)).length;
    const need = Math.max(0, round.minimumJudges - have);
    if (!need) continue;
    const chosen = pool
      .filter((j) => !rows.some((e) => e.judgeId === j.id) && !conflicted(j.id, p.teamId))
      .sort((a, b) => load.get(a.id)! - load.get(b.id)! || a.id.localeCompare(b.id))
      .slice(0, need);
    for (const j of chosen) load.set(j.id, load.get(j.id)! + 1);
    // A project already judged in this round keeps its pinned submission.
    const submissionId = rows[0]?.submissionId ?? p.submissionId;
    if (chosen.length) proposals.push({ projectId: p.projectId, submissionId, booth: p.booth, team: p.team, title: p.title, judgeIds: chosen.map((j) => j.id) });
    if (chosen.length < need) shortfalls.push({ projectId: p.projectId, booth: p.booth, team: p.team, missing: need - chosen.length });
  }
  const boothOf = new Map(projects.map((p) => [p.projectId, p.booth]));
  const routes = pool.map((j) => ({
    judgeId: j.id, name: j.name,
    booths: [...evaluations.filter((e) => e.judgeId === j.id && !e.recusal).map((e) => ({ projectId: e.projectId, booth: boothOf.get(e.projectId) ?? null })),
      ...proposals.filter((p) => p.judgeIds.includes(j.id)).map((p) => ({ projectId: p.projectId, booth: p.booth }))]
      .sort(byBooth).map((x) => x.booth),
  }));
  const signature = createHash('sha256').update(JSON.stringify([round.id, proposals.map((p) => [p.projectId, p.submissionId, p.judgeIds])])).digest('hex');
  const names = new Map(judges.map((j) => [j.id, j.name]));
  return {
    signature, routes, shortfalls,
    proposals: proposals.map((p) => ({ ...p, judges: p.judgeIds.map((id) => ({ id, name: names.get(id)! })) })),
  };
}

export async function previewRoute(tx: Tx, actor: Actor, roundId: string) {
  requirePermission(actor, 'judging.manage', await scopeOf(tx));
  const round = await readRound(tx, roundId);
  if (round.state === 'published') throw invalidState();
  return routePlan(tx, round);
}

export async function applyRoute(tx: Tx, actor: Actor, input: Extract<Action, { action: 'route' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.manage', scope);
  await lockEvent(tx);
  const round = await readRound(tx, input.roundId, true);
  if (round.state === 'published') throw invalidState();
  const plan = await routePlan(tx, round);
  if (plan.signature !== input.signature) {
    throw busy('plan_changed', 'Төлөвлөгөө өөрчлөгдсөн байна. Дахин урьдчилан харна уу.', 'The plan changed. Preview it again.');
  }
  let created = 0;
  for (const p of plan.proposals) {
    for (const judgeId of p.judgeIds) {
      await assignJudge(tx, actor, DARKHAN, { roundId: round.id, submissionId: p.submissionId, judgeId });
      created++;
    }
  }
  await audit(tx, actor, scope, 'judging_route_applied', round.id, String(created));
  return { created, shortfalls: plan.shortfalls };
}

/** Exact ties left after both rubric tie-breaks among complete projects, with decision and blocking state. */
function tieState(round: Round, complete: Tally[], decisions: { groupKey: string; ordered: string[]; reason: string }[]) {
  const plain = rankTallies(complete, []);
  const picked = round.stage === 'final' ? pickAwards(plain.ranks) : pickFinalists(plain.ranks);
  const blocking = new Set(blockingTies(plain.unresolved, plain.ranks, round.stage, picked).map(groupKey));
  return plain.unresolved.map((group) => {
    const decision = decisions.find((d) => d.groupKey === groupKey(group));
    return { projectIds: group, blocking: blocking.has(groupKey(group)), ordered: decision?.ordered ?? null, reason: decision?.reason ?? null };
  });
}

export async function decideTie(tx: Tx, actor: Actor, input: Extract<Action, { action: 'tie' }>) {
  const scope = await scopeOf(tx);
  requirePermission(actor, 'judging.manage', scope);
  await lockEvent(tx);
  const round = await readRound(tx, input.roundId, true);
  if (round.state !== 'open') throw invalidState();
  const complete = tallies(round, await roundProjects(tx, round), await roundEvaluations(tx, round.id), round.minimumJudges);
  const key = groupKey(input.ordered);
  if (!rankTallies(complete, []).unresolved.some((g) => groupKey(g) === key)) {
    throw busy('not_tied', 'Эдгээр төсөл тэнцээгүй байна.', 'These projects are not tied.');
  }
  await tx.insert(s.osTieDecisions).values({ eventId: DARKHAN, roundId: round.id, groupKey: key, ordered: input.ordered, reason: input.reason, decidedBy: actor.id })
    .onConflictDoUpdate({ target: [s.osTieDecisions.roundId, s.osTieDecisions.groupKey], set: { ordered: input.ordered, reason: input.reason, decidedBy: actor.id, createdAt: new Date() } });
  await audit(tx, actor, scope, 'tie_decided', round.id, input.reason);
}

/** Staff-only coverage, conflicts, feedback and provisional standings for one round. */
export async function coverage(tx: Tx, actor: Actor, roundId: string) {
  // Organizers manage judging; the admin space reads it before publishing results (read-only).
  const scope = await scopeOf(tx);
  const manage = can(actor, 'judging.manage', scope);
  if (!manage && !can(actor, 'role.manage', scope)) throw forbidden();
  const round = await readRound(tx, roundId);
  const projects = await roundProjects(tx, round);
  const evaluations = await roundEvaluations(tx, round.id);
  const judges = await activeJudges(tx);
  const names = new Map(judges.map((j) => [j.id, j.name]));
  const others = evaluations.filter((e) => !names.has(e.judgeId)).map((e) => e.judgeId);
  if (others.length) {
    const rows = await tx.select({ id: s.users.id, name: s.userProfiles.displayName }).from(s.users)
      .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id)).where(inArray(s.users.id, others));
    for (const r of rows) names.set(r.id, label(r.name, r.id));
  }
  const points = (values: Record<string, number>) =>
    round.criteria.reduce((sum, c) => sum + (values[c.key] ?? 0) * (round.scoreScale === 'points' ? 1 : c.weight / 10), 0);
  const conflicts = await tx.select({
    id: s.osJudgeConflicts.id, judgeId: s.osJudgeConflicts.judgeId, teamId: s.osJudgeConflicts.teamId, team: s.osTeams.name,
    category: s.osJudgeConflicts.category, note: s.osJudgeConflicts.note, recordedBy: s.osJudgeConflicts.recordedBy, createdAt: s.osJudgeConflicts.createdAt,
  }).from(s.osJudgeConflicts).innerJoin(s.osTeams, eq(s.osTeams.id, s.osJudgeConflicts.teamId))
    .where(eq(s.osJudgeConflicts.eventId, DARKHAN)).orderBy(desc(s.osJudgeConflicts.createdAt)).limit(300);
  const judgeSchools = await tx.select({ judgeId: s.osJudgeSchools.judgeId, schoolKey: s.osJudgeSchools.schoolKey }).from(s.osJudgeSchools)
    .where(eq(s.osJudgeSchools.eventId, DARKHAN));
  const decisions = await tx.select({ groupKey: s.osTieDecisions.groupKey, ordered: s.osTieDecisions.ordered, reason: s.osTieDecisions.reason })
    .from(s.osTieDecisions).where(eq(s.osTieDecisions.roundId, round.id));
  const complete = tallies(round, projects, evaluations, round.minimumJudges);
  const provisional = rankTallies(tallies(round, projects, evaluations), decisions);
  const tallyOf = new Map(tallies(round, projects, evaluations).map((t) => [t.projectId, t]));
  // The admin space reads standings only: no feedback, conflict notes or school affiliations.
  const schools = manage ? await tx.select({ key: s.osSchools.key, name: s.osSchools.name }).from(s.osSchools)
    .where(eq(s.osSchools.eventId, DARKHAN)).orderBy(asc(s.osSchools.name)) : [];
  return {
    manage, schools,
    round: { id: round.id, name: round.name, stage: round.stage, state: round.state, minimumJudges: round.minimumJudges, scale: round.scoreScale, criteria: round.criteria },
    judges: judges.map((j) => ({
      ...j, school: manage ? judgeSchools.find((x) => x.judgeId === j.id)?.schoolKey ?? null : null,
      assigned: evaluations.filter((e) => e.judgeId === j.id && !e.recusal).length,
      confirmed: evaluations.filter((e) => e.judgeId === j.id && isValid(e)).length,
    })),
    projects: projects.map((p) => {
      const rows = evaluations.filter((e) => e.projectId === p.projectId);
      const valid = rows.filter(isValid).length;
      const open = rows.filter(isOpen).length;
      return {
        projectId: p.projectId, teamId: p.teamId, booth: p.booth, team: p.team, title: p.title, category: p.category,
        valid, open, needed: Math.max(0, round.minimumJudges - valid - open), complete: valid >= round.minimumJudges && open === 0,
        evaluations: rows.map((e) => ({
          id: e.id, judgeId: e.judgeId, judge: names.get(e.judgeId) ?? '—',
          state: e.recusal ? 'recused' as const : !e.eligible ? 'ineligible' as const : e.lockedAt ? 'confirmed' as const : e.values && Object.keys(e.values).length ? 'draft' as const : 'empty' as const,
          recusal: manage ? e.recusal : e.recusal && 'Хасагдсан', note: manage ? e.note : '', points: e.lockedAt && e.values ? points(e.values) : null,
        })),
      };
    }),
    conflicts: manage ? conflicts.map((c) => ({ ...c, judge: names.get(c.judgeId) ?? label(null, c.judgeId), byJudge: c.recordedBy === c.judgeId })) : [],
    standings: provisional.ranks.map((r) => {
      const t = tallyOf.get(r.projectId)!;
      return { ...r, mean: t.total / t.n / 10, contribution: t.contribution / t.n, functionality: t.functionality / t.n, complete: t.n >= round.minimumJudges };
    }),
    ties: tieState(round, complete, decisions),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Public stage board

const safe = (v: string | null | undefined) => (v && display.safeParse(v).success ? v : null);

/**
 * Public live stage payload. Published information only: EXPO finalists after the EXPO round is published, the
 * final ranking and awards after the final is published. Before that, only evaluation counts. Never a score.
 */
export async function stageBoard() {
  const db = await getDb();
  const rounds = await db.select({ id: s.osRounds.id, stage: s.osRounds.stage, state: s.osRounds.state, publishedAt: s.osRounds.publishedAt })
    .from(s.osRounds).where(eq(s.osRounds.eventId, DARKHAN)).orderBy(desc(s.osRounds.publishedAt), desc(s.osRounds.createdAt)).limit(50);
  const open = rounds.find((r) => r.state === 'open');
  let progress: { stage: 'expo' | 'final'; completed: number; assigned: number; projects: number } | null = null;
  if (open) {
    const rows = await db.select({ projectId: s.osAssignments.projectId, lockedAt: s.osAssignments.lockedAt }).from(s.osAssignments)
      .where(and(eq(s.osAssignments.roundId, open.id), isNull(s.osAssignments.recusal)));
    progress = { stage: open.stage, completed: rows.filter((r) => r.lockedAt).length, assigned: rows.length, projects: new Set(rows.map((r) => r.projectId)).size };
  }
  const final = rounds.find((r) => r.stage === 'final' && r.state === 'published');
  const expo = rounds.find((r) => r.stage === 'expo' && r.state === 'published');
  const updatedAt = new Date().toISOString();
  if (final) {
    const data = await publicResults(DARKHAN, final.id);
    if ('stage' in data && data.stage === 'final') {
      return {
        phase: 'final' as const, updatedAt, progress: null,
        awards: (data.awards ?? []).map((a) => ({ award: a.award, team: safe(a.team), title: safe(a.title) })),
        ranking: (data.results ?? []).map((r) => ({ rank: r.rank, team: safe(r.team), title: safe(r.title), category: r.category ?? null })),
      };
    }
  }
  if (expo) {
    const data = await publicResults(DARKHAN, expo.id);
    if ('stage' in data && data.stage === 'expo') {
      return {
        phase: 'finalists' as const, updatedAt, progress: progress?.stage === 'final' ? progress : null,
        finalists: (data.results ?? []).map((r) => ({ team: safe(r.team), title: safe(r.title), category: r.category ?? null })),
      };
    }
  }
  return { phase: progress ? ('judging' as const) : ('waiting' as const), updatedAt, progress };
}
export type StageBoard = Awaited<ReturnType<typeof stageBoard>>;
