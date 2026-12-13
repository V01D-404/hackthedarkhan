import { DARKHAN } from '@/lib/darkhan';
import { exists, or,and, asc, desc, eq, inArray, isNotNull, isNull, notExists } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import { DARKHAN_RUBRIC, projectCategories, type Award, type ProjectCategory } from '@/lib/os-contract';
import type { PublishedRank, assignmentInput, conflictInput, correctionInput, evaluationInput, roundInput, roundStateInput } from '@/lib/os-contract';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { can, requirePermission, resolveScope, type Actor, type ResolvedScope } from './os-access';
import { recordedConflict } from './judging-conflicts';
import { blockingTies, rankTallies, scoreOf, tally } from './judging-rank';

const busy = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const invalidState = () => busy('round_state', 'Шүүгчийн шатны төлөв тохирохгүй байна.', 'The operation is unavailable in this round state.');

async function eventScope(tx: Tx, eventId: string) {
  if (eventId === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id: eventId });
}

const roundKey = (eventId: string, roundId: string) => and(eq(s.osRounds.eventId, eventId), eq(s.osRounds.id, roundId));

async function lockRound(tx: Tx, eventId: string, roundId: string) {
  const [round] = await tx.select().from(s.osRounds).where(roundKey(eventId, roundId)).for('update');
  if (!round) throw notFound();
  return round;
}

async function eventLock(tx: Tx, eventId: string) {
  await tx.select({ id: s.eventSettings.eventId }).from(s.eventSettings).where(eq(s.eventSettings.eventId, eventId)).for('update');
}

function memberConflict(tx: Tx, judgeId: string | typeof s.osAssignments.judgeId, eventId: string) {
  return tx.select({id:s.osProjects.id}).from(s.osProjects)
    .leftJoin(s.osTeamMembers,eq(s.osTeamMembers.teamId,s.osProjects.teamId))
    .leftJoin(s.osGuidance,eq(s.osGuidance.teamId,s.osProjects.teamId))
    .where(and(eq(s.osProjects.id,s.osAssignments.projectId),eq(s.osProjects.eventId,eventId),
     or(eq(s.osTeamMembers.userId,judgeId),eq(s.osGuidance.mentorId,judgeId))));
}

// Shared by panel assignment and the staff MCP coverage counters.
export function eligibleJudge(tx: Tx, eventId: string) {
  return and(
    exists(tx.select({ id: s.users.id }).from(s.users)
      .innerJoin(s.scopedRoleGrants, eq(s.scopedRoleGrants.userId, s.users.id))
      .where(and(eq(s.users.id, s.osAssignments.judgeId), eq(s.scopedRoleGrants.eventId, eventId),
        eq(s.scopedRoleGrants.role, 'judge'), isNull(s.users.disabledAt),
        isNotNull(s.users.emailVerifiedAt), isNotNull(s.users.totpEnabledAt)))),
    notExists(memberConflict(tx, s.osAssignments.judgeId, eventId)),
  );
}

async function lockAssignmentRound(tx: Tx, eventId: string, id: string) {
  const [hit] = await tx.select({ roundId: s.osAssignments.roundId }).from(s.osAssignments)
    .innerJoin(s.osRounds, eq(s.osRounds.id, s.osAssignments.roundId))
    .where(and(eq(s.osRounds.eventId, eventId), eq(s.osAssignments.id, id)));
  if (!hit) throw notFound();
  const round = await lockRound(tx, eventId, hit.roundId);
  const [assignment] = await tx.select().from(s.osAssignments).where(eq(s.osAssignments.id, id));
  if (!assignment) throw notFound();
  return { round, assignment };
}

async function record(tx: Tx, actor: Actor, scope: ResolvedScope, action: string, subject: string, detail?: string) {
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action, subject, detail });
}

/** Up to two finalists per category from the latest published EXPO round. */
export function pickFinalists(ranks: PublishedRank[]) {
  const out: PublishedRank[] = [];
  for (const category of projectCategories) {
    out.push(...ranks.filter(r => r.category === category).sort((a, b) => a.rank - b.rank || a.projectId.localeCompare(b.projectId)).slice(0, 2));
  }
  return out;
}

/** Grand prize first, then one award per category. A project never receives two cash awards. */
export function pickAwards(ranks: PublishedRank[]): Award[] {
  const ordered = [...ranks].sort((a, b) => a.rank - b.rank || a.projectId.localeCompare(b.projectId));
  if (!ordered.length) return [];
  const [grand] = ordered;
  const awards: Award[] = [{ award: 'grand', projectId: grand.projectId, title: grand.title, team: grand.team }];
  for (const category of projectCategories) {
    const winner = ordered.find(r => r.category === category && r.projectId !== grand.projectId);
    if (winner) awards.push({ award: category, projectId: winner.projectId, title: winner.title, team: winner.team });
  }
  return awards;
}

export async function finalists(tx: Tx, eventId: string) {
  const [expo] = await tx.select({ published: s.osRounds.published }).from(s.osRounds)
    .where(and(eq(s.osRounds.eventId, eventId), eq(s.osRounds.stage, 'expo'), eq(s.osRounds.state, 'published')))
    .orderBy(desc(s.osRounds.publishedAt)).limit(1);
  return expo?.published ? pickFinalists(expo.published) : null;
}

export async function createRound(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof roundInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.manage', scope);
  if (eventId === DARKHAN) {
    // The approved 100-point rubric and at least three independent valid scores per project.
    if (input.minimumJudges < 3 || input.minimumJudges > 5 || input.criteria.length !== DARKHAN_RUBRIC.length
      || input.criteria.some((c, i) => c.weight !== DARKHAN_RUBRIC[i])) {
      throw bad(l('Шалгуурын жин 20/25/15/25/15, шүүгчийн тоо 3–5 байна.', 'Use weights 20/25/15/25/15 and three to five judges.'), 'rubric');
    }
    if (input.stage === 'final' && !(await finalists(tx, eventId))?.length) {
      throw busy('expo_pending', 'EXPO шатны дүн нийтлэгдээгүй байна.', 'Publish the EXPO round before the final.');
    }
  }
  // HTD 2027 rounds store rubric points (0..weight) per criterion; other events keep the 0–10 scale.
  const [row] = await tx.insert(s.osRounds).values({ ...input, stage: input.stage ?? 'expo', eventId, scoreScale: eventId === DARKHAN ? 'points' : 'ten' }).returning();
  await record(tx, actor, scope, 'judging_round_created', row.id);
  return row;
}

export async function rounds(tx: Tx, actor: Actor, eventId: string) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.manage', scope);
  return tx.select().from(s.osRounds).where(eq(s.osRounds.eventId, eventId)).orderBy(asc(s.osRounds.createdAt)).limit(50);
}

export async function assignJudge(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof assignmentInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.manage', scope);
  await eventLock(tx, eventId);
  const round = await lockRound(tx, eventId, input.roundId);
  if (round.state === 'published') throw invalidState();
  const [work] = await tx.select({ projectId: s.osProjects.id, teamId: s.osProjects.teamId }).from(s.osSubmissions)
    .innerJoin(s.osProjects, eq(s.osProjects.id, s.osSubmissions.projectId))
    .where(and(eq(s.osProjects.eventId, eventId), eq(s.osSubmissions.id, input.submissionId)));
  if (!work) throw notFound();
  const [judge] = await tx.select({ id: s.users.id }).from(s.scopedRoleGrants).innerJoin(s.users, eq(s.users.id, s.scopedRoleGrants.userId))
    .where(and(eq(s.scopedRoleGrants.eventId, eventId), eq(s.scopedRoleGrants.userId, input.judgeId),
      eq(s.scopedRoleGrants.role, 'judge'), isNotNull(s.users.totpEnabledAt), isNotNull(s.users.emailVerifiedAt), isNull(s.users.disabledAt)));
  const [member] = await tx.select({ id: s.osTeamMembers.userId }).from(s.osTeamMembers)
    .where(and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.teamId, work.teamId), eq(s.osTeamMembers.userId, input.judgeId)));
  const [mentor]=await tx.select({id:s.osGuidance.teamId}).from(s.osGuidance).where(and(eq(s.osGuidance.teamId,work.teamId),eq(s.osGuidance.mentorId,input.judgeId)));
  if (!judge || member || mentor) throw forbidden();
  if (eventId === DARKHAN && await recordedConflict(tx, eventId, input.judgeId, work.teamId)) {
    throw busy('conflict', 'Энэ шүүгч тухайн багтай ашиг сонирхлын зөрчилтэй.', 'The judge has a recorded conflict with this team.');
  }
  const [previous] = await tx.select({ submissionId: s.osAssignments.submissionId }).from(s.osAssignments)
    .where(and(eq(s.osAssignments.roundId, round.id), eq(s.osAssignments.projectId, work.projectId))).limit(1);
  if (eventId === DARKHAN && round.stage === 'final' && !(await finalists(tx, eventId))?.some(f => f.projectId === work.projectId)) {
    throw busy('not_finalist', 'Энэ төсөл финалд шалгараагүй.', 'This project is not a finalist.');
  }
  if (previous && previous.submissionId !== input.submissionId) {
    throw busy('different_submission', 'Өөр хувилбарт шүүгч томилсон байна.', 'This project already has a pinned submission in the round.');
  }
  if (eventId === DARKHAN) {
    // The round lock serialises simultaneous assignments. A recusal frees the place.
    const panel = await tx.selectDistinct({ id: s.osAssignments.judgeId }).from(s.osAssignments)
      .where(and(eq(s.osAssignments.roundId, round.id), isNull(s.osAssignments.recusal), eligibleJudge(tx, eventId)));
    if (panel.length >= 5 && !panel.some(j => j.id === input.judgeId)) {
      throw busy('judge_limit', 'Энэ шатанд таван шүүгч томилсон байна.', 'This round already has five judges.');
    }
  }
  const [created] = await tx.insert(s.osAssignments).values({ ...input, projectId: work.projectId }).onConflictDoNothing()
    .returning({ id: s.osAssignments.id });
  if (!created) throw busy('already_assigned', 'Шүүгч өмнө нь томилогдсон.', 'The judge is already assigned.');
  const row = { ...created, ...input, projectId: work.projectId };
  await record(tx, actor, scope, 'judge_assigned', row.id);
  return row;
}

export async function assignments(tx: Tx, actor: Actor, eventId: string, roundId: string) {
  requirePermission(actor, 'judging.manage', await eventScope(tx, eventId));
  return tx.select({
    id: s.osAssignments.id, projectId: s.osAssignments.projectId, judgeId: s.osAssignments.judgeId,
    submissionId: s.osAssignments.submissionId, lockedAt: s.osAssignments.lockedAt,
    recused: isNotNull(s.osAssignments.recusal),
  }).from(s.osAssignments).innerJoin(s.osRounds, eq(s.osAssignments.roundId, s.osRounds.id))
    .where(roundKey(eventId, roundId)).orderBy(asc(s.osAssignments.id)).limit(1200);
}

export async function judgeWork(tx: Tx, actor: Actor, eventId: string, roundId: string) {
  requirePermission(actor, 'judging.score', await eventScope(tx, eventId));
  const work = await tx.select({
    booth:s.osProjects.booth,team:s.osTeams.name,assignmentId: s.osAssignments.id, roundId: s.osRounds.id, state: s.osRounds.state, criteria: s.osRounds.criteria,
    scale: s.osRounds.scoreScale,
    projectId: s.osAssignments.projectId, submission: s.osSubmissions.snapshot, values: s.osAssignments.values,
    note: s.osAssignments.note, lockedAt: s.osAssignments.lockedAt, recusal: s.osAssignments.recusal,
  }).from(s.osAssignments).innerJoin(s.osRounds, eq(s.osAssignments.roundId, s.osRounds.id))
    .innerJoin(s.osSubmissions, eq(s.osSubmissions.id, s.osAssignments.submissionId))
    .innerJoin(s.osProjects,eq(s.osProjects.id,s.osAssignments.projectId))
    .innerJoin(s.osTeams,eq(s.osTeams.id,s.osProjects.teamId))
    .where(and(roundKey(eventId, roundId), eq(s.osAssignments.judgeId, actor.id), notExists(memberConflict(tx, actor.id, eventId)))).orderBy(asc(s.osAssignments.id)).limit(150);
  return work.map(row => row.recusal ? { ...row, submission: null } : row);
}

export async function score(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof evaluationInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.score', scope);
  await eventLock(tx, eventId);
  const { round, assignment } = await lockAssignmentRound(tx, eventId, input.assignmentId);
  if (assignment.judgeId !== actor.id) throw forbidden();
  const [eligible] = await tx.select({ id: s.osAssignments.id }).from(s.osAssignments)
    .where(and(eq(s.osAssignments.id, assignment.id), notExists(memberConflict(tx, actor.id, eventId))));
  if (!eligible) throw forbidden();
  if (round.state !== 'open' || assignment.lockedAt || assignment.recusal) throw invalidState();
  // Each value stays within its criterion: rubric points (0..weight) for HTD 2027 rounds, else 0–10.
  if (Object.keys(input.values).some(key => !round.criteria.some(c => c.key === key))
    || round.criteria.some(c => (input.values[c.key] ?? 0) > (round.scoreScale === 'points' ? c.weight : 10))
    || (input.finalize && round.criteria.some(c => !Object.hasOwn(input.values, c.key)))) {
    throw bad(l('Үнэлгээний шалгуураа шалгана уу.', 'Check the evaluation criteria.'), 'invalid_scores');
  }
  const lockedAt = input.finalize ? new Date() : null;
  await tx.update(s.osAssignments).set({ values: input.values, note: input.note, lockedAt }).where(eq(s.osAssignments.id, assignment.id));
  await record(tx, actor, scope, input.finalize ? 'evaluation_finalized' : 'evaluation_saved', assignment.id);
  return { assignmentId: assignment.id, lockedAt };
}

export async function recuse(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof conflictInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.score', scope);
  const { round, assignment } = await lockAssignmentRound(tx, eventId, input.assignmentId);
  if (assignment.judgeId !== actor.id) throw forbidden();
  if (round.state === 'published' || assignment.lockedAt || assignment.recusal) throw invalidState();
  await tx.update(s.osAssignments).set({ recusal: input.reason, values: null, note: '' }).where(eq(s.osAssignments.id, assignment.id));
  await record(tx, actor, scope, 'judge_recused', assignment.id);
}

export async function correct(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof correctionInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'judging.manage', scope);
  const { round, assignment } = await lockAssignmentRound(tx, eventId, input.assignmentId);
  if (assignment.judgeId === actor.id) throw forbidden();
  if (round.state !== 'open' || !assignment.lockedAt || assignment.recusal) throw invalidState();
  await tx.update(s.osAssignments).set({ lockedAt: null }).where(eq(s.osAssignments.id, assignment.id));
  await record(tx, actor, scope, 'evaluation_reopened', assignment.id, input.reason);
}

export function rank(scores: Omit<PublishedRank, 'rank'>[]): PublishedRank[] {
  return [...scores].sort((a, b) => b.score - a.score || a.projectId.localeCompare(b.projectId))
    .map((score, _index, sorted) => ({ ...score, rank: sorted.findIndex(row => row.score === score.score) + 1 }));
}

export async function transitionRound(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof roundStateInput>) {
  const scope = await eventScope(tx, eventId);
  // Publication is an admin-space action (role.manage, rechecked below); opening a round is an organizer one.
  requirePermission(actor, input.state === 'published' ? 'role.manage' : 'judging.manage', scope);
  await eventLock(tx, eventId);
  const round = await lockRound(tx, eventId, input.roundId);
  if (round.state === input.state) return round;
  if (input.state === 'open' && round.state !== 'draft' || input.state === 'published' && round.state !== 'open') {
    throw invalidState();
  }

  let published: PublishedRank[] | null = null;
  if (input.state === 'published') {
    if ((eventId===DARKHAN && (!input.publicationApproved || round.minimumJudges<3)) || !can(actor, 'role.manage', scope)) throw forbidden();
    const chosen = eventId === DARKHAN && round.stage === 'final' ? new Set((await finalists(tx, eventId))?.map(f => f.projectId)) : null;
    const all = (await tx.selectDistinct({ team:s.osTeams.name, projectId: s.osProjects.id, category: s.osProjects.category }).from(s.osProjects).innerJoin(s.osTeams,eq(s.osTeams.id,s.osProjects.teamId))
      .innerJoin(s.osSubmissions, eq(s.osSubmissions.projectId, s.osProjects.id)).where(eq(s.osProjects.eventId, eventId)))
      .filter(p => !chosen || chosen.has(p.projectId));
    const assigned = await tx.select({ assignment: s.osAssignments, snapshot: s.osSubmissions.snapshot })
      .from(s.osAssignments).innerJoin(s.osSubmissions, eq(s.osAssignments.submissionId, s.osSubmissions.id))
      .where(and(eq(s.osAssignments.roundId, round.id), notExists(memberConflict(tx, s.osAssignments.judgeId, eventId))));
    const pending = () => busy('evaluation_pending', 'Төслүүдийн үнэлгээ бүрэн болоогүй байна.', 'Projects are missing completed evaluations.');
    if (!all.length) throw pending();
    // A suspended account or a revoked judge grant cannot contribute a score to a new publication.
    const active = assigned.length ? await tx.select({ id: s.users.id }).from(s.scopedRoleGrants)
      .innerJoin(s.users, eq(s.users.id, s.scopedRoleGrants.userId))
      .where(and(eq(s.scopedRoleGrants.eventId, eventId), eq(s.scopedRoleGrants.role, 'judge'), isNotNull(s.users.totpEnabledAt), isNotNull(s.users.emailVerifiedAt),
        isNull(s.users.disabledAt), inArray(s.users.id, assigned.map(row => row.assignment.judgeId)))) : [];
    const activeIds = new Set(active.map(row => row.id));
    const panels = new Map<string, typeof assigned>();
    for (const row of assigned) {
      const a = row.assignment;
      if (a.recusal || !activeIds.has(a.judgeId)) continue;
      const panel = panels.get(a.projectId) ?? [];
      panel.push(row);
      panels.set(a.projectId, panel);
    }
    // A revoked judge could have been reinstated after a replacement was assigned.
    if (eventId === DARKHAN && new Set([...panels.values()].flat().map(r => r.assignment.judgeId)).size > 5) {
      throw busy('judge_limit', 'Идэвхтэй шүүгчийн тоог шалгана уу.', 'Review the active panel before publishing.');
    }
    // A draft never counts and is never read as zero: it must be confirmed or excluded by an organizer first.
    const tallies = all.map(({ projectId,team,category }) => {
      const panel = panels.get(projectId) ?? [];
      if (panel.length < round.minimumJudges || panel.some(({ assignment }) => !assignment.lockedAt || !assignment.values)) throw pending();
      return tally({ ...(eventId===DARKHAN?{team,category:category as ProjectCategory|null}:{}), projectId, title: panel[0].snapshot.title },
        round.scoreScale, round.criteria, panel.map(({ assignment }) => assignment.values!));
    });
    if (eventId === DARKHAN) {
      // Official §11.1: mean, then student contribution, then functionality, then a recorded reasoned decision.
      const decisions = await tx.select({ groupKey: s.osTieDecisions.groupKey, ordered: s.osTieDecisions.ordered })
        .from(s.osTieDecisions).where(eq(s.osTieDecisions.roundId, round.id));
      const { ranks, unresolved } = rankTallies(tallies, decisions);
      const picked = round.stage === 'final' ? pickAwards(ranks) : pickFinalists(ranks);
      if (blockingTies(unresolved, ranks, round.stage, picked).length) {
        throw busy('tie_unresolved', 'Шалгарах байр эсвэл шагналд нөлөөлөх тэнцээ шийдвэрлэгдээгүй байна.', 'A tie that affects finalists or awards needs a recorded decision.');
      }
      published = ranks;
    } else {
      published = rank(tallies.map(t => ({ projectId: t.projectId, title: t.title, score: scoreOf(t), evaluations: t.n })));
    }
  }
  const awards = published && eventId === DARKHAN && round.stage === 'final' ? pickAwards(published) : null;
  const [row] = await tx.update(s.osRounds).set({ state: input.state, published, awards, publishedAt: published ? new Date() : null })
    .where(roundKey(eventId, round.id)).returning();
  await record(tx, actor, scope, 'judging_round_' + input.state, round.id);
  return row;
}

export async function publicResults(eventId: string, roundId: string) {
  const db = await getDb();
  const [row] = await db.select({ results: s.osRounds.published, publishedAt: s.osRounds.publishedAt, stage: s.osRounds.stage, awards: s.osRounds.awards }).from(s.osRounds)
    .where(and(roundKey(eventId, roundId), eq(s.osRounds.state, 'published')));
  if (!row) throw notFound();
  // Public view: EXPO shows finalists only (no full ranking of children's teams); the final shows ranks and awards.
  if(eventId===DARKHAN&&row.stage==='expo')return {stage:'expo' as const,results:pickFinalists(row.results??[]).map(({team,title,category})=>({team,title,category}))};
  if(eventId===DARKHAN)return {stage:'final' as const,awards:(row.awards??[]).map(({award,team,title})=>({award,team,title})),
    results:row.results?.map(({team,title,rank,category})=>({team,title,rank,category}))};
  return row;
}

export async function publishedResultStamp(eventId: string, roundId: string) {
  const db = await getDb();
  const [row] = await db.select({ publishedAt: s.osRounds.publishedAt }).from(s.osRounds)
    .where(and(roundKey(eventId, roundId), eq(s.osRounds.state, 'published')));
  return row?.publishedAt?.toISOString() ?? '';
}
