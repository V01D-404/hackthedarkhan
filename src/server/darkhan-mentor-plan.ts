// Automatic mentor assignment for HACK THE DARKHAN 2027: load the inputs, plan with the pure `planMentors`,
// and apply transactionally. Callers hold the event_settings row lock (FOR UPDATE), which serialises every
// team, membership and guidance write for the event; DB triggers (mentor_limit, mentor_pool) are the backstop.
import { createHash } from 'node:crypto';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { DARKHAN as id, skills } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import { isCategory, isSkill, planMentors, type Category, type MentorPlan, type PlanMentor, type PlanTeam } from './team-match';

const intake = s.osMentorIntake;

/** Seated, verified, MFA-enabled, not disabled mentors with an event mentor grant, in seat order. */
export async function eligibleMentors(tx: Tx): Promise<(PlanMentor & { seat: number })[]> {
  const rows = await tx
    .select({ id: intake.userId, seat: intake.seat, expertise: s.osMentors.expertise, focus: s.osMentorFocus.categories })
    .from(intake)
    .innerJoin(
      s.scopedRoleGrants,
      and(eq(s.scopedRoleGrants.userId, intake.userId), eq(s.scopedRoleGrants.eventId, id), eq(s.scopedRoleGrants.role, 'mentor')),
    )
    .innerJoin(s.osMentors, and(eq(s.osMentors.mentorId, intake.userId), eq(s.osMentors.eventId, id)))
    .innerJoin(s.users, eq(s.users.id, intake.userId))
    .leftJoin(s.osMentorFocus, and(eq(s.osMentorFocus.eventId, id), eq(s.osMentorFocus.mentorId, intake.userId)))
    .where(
      and(
        eq(intake.eventId, id),
        isNotNull(intake.seat),
        isNull(s.users.disabledAt),
        isNotNull(s.users.totpEnabledAt),
        isNotNull(s.users.emailVerifiedAt),
      ),
    )
    .orderBy(intake.seat);
  return rows.map((r) => ({
    id: r.id,
    seat: r.seat!,
    skills: (r.expertise ?? []).filter(isSkill),
    categories: (r.focus ?? []).filter(isCategory),
  }));
}

/** Formed teams with category (project, else planned), member skills, wanted skills and current guidance. */
export type TeamRow = PlanTeam & {
  name: string;
  size: number;
  manual: boolean;
  noted: boolean;
  recruiting: boolean;
  captainId: string | null;
  planned: Category | null;
};
export async function planTeams(tx: Tx): Promise<TeamRow[]> {
  const t = s.osTeams,
    p = s.osTeamProfiles,
    g = s.osGuidance;
  const rows = await tx
    .select({
      id: t.id,
      name: t.name,
      skill: t.skill,
      recruiting: t.recruiting,
      captainId: t.captainId,
      wanted: p.wanted,
      planned: p.category,
      hold: p.mentorHold,
      category: s.osProjects.category,
      mentor: g.mentorId,
      manual: g.manual,
      note: g.note,
    })
    .from(t)
    .leftJoin(p, and(eq(p.eventId, t.eventId), eq(p.teamId, t.id)))
    .leftJoin(s.osProjects, and(eq(s.osProjects.eventId, t.eventId), eq(s.osProjects.teamId, t.id)))
    .leftJoin(g, eq(g.teamId, t.id))
    .where(and(eq(t.eventId, id), isNotNull(t.captainId)))
    .orderBy(t.createdAt, t.id);
  const members = rows.length
    ? await tx
        .select({ team: s.osTeamMembers.teamId, answers: s.osApplications.answers })
        .from(s.osTeamMembers)
        .leftJoin(
          s.osApplications,
          and(eq(s.osApplications.eventId, s.osTeamMembers.eventId), eq(s.osApplications.userId, s.osTeamMembers.userId)),
        )
        .where(and(eq(s.osTeamMembers.eventId, id), inArray(s.osTeamMembers.teamId, rows.map((r) => r.id))))
    : [];
  return rows.map((r, rank) => {
    const mine = members.filter((m) => m.team === r.id);
    const category = isCategory(r.category) ? r.category : isCategory(r.planned) ? r.planned : null;
    const wanted = (r.wanted ?? (r.skill ? [r.skill] : [])).filter(isSkill);
    return {
      id: r.id,
      name: r.name,
      recruiting: r.recruiting,
      captainId: r.captainId,
      planned: isCategory(r.planned) ? r.planned : null,
      rank,
      category,
      present: [...new Set(mine.map((m) => m.answers?.skill).filter(isSkill))],
      wanted,
      size: mine.length,
      current: r.mentor ?? null,
      manual: !!r.manual,
      noted: !!r.note,
      pinned: !!r.mentor && (!!r.manual || !!r.note),
      hold: !!r.hold,
    };
  });
}

export async function computePlan(tx: Tx) {
  const teams = await planTeams(tx);
  const mentors = await eligibleMentors(tx);
  const [cfg] = await tx.select({ order: s.eventSettings.skillOrder }).from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
  const related: Record<string, string> = {};
  (cfg?.order ?? []).forEach((j, i) => {
    if (skills[i] && skills[j] && i !== j) related[skills[i]] = skills[j];
  });
  const input = {
    related,
    teams: teams.map(({ id, rank, category, present, wanted, current, pinned, hold }) => ({ id, rank, category, present, wanted, current, pinned, hold })),
    mentors: mentors.map(({ id, skills, categories }) => ({ id, skills, categories })),
  };
  const plan = planMentors(input);
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 32);
  return { plan, fingerprint, teams, mentors };
}

export type AppliedPlan = { plan: MentorPlan; fingerprint: string; changed: { teamId: string; from: string | null; to: string | null }[] };

/**
 * Applies the plan: only non-pinned, non-held teams change. Rows that change are deleted first and then inserted,
 * so no intermediate state exceeds two teams per mentor or 20 mentors. Idempotent: a second run changes nothing.
 */
export async function applyMentorPlan(tx: Tx): Promise<AppliedPlan> {
  const { plan, fingerprint, teams } = await computePlan(tx);
  const target = new Map(plan.pairs.map((p) => [p.teamId, p.mentorId]));
  const changed: AppliedPlan['changed'] = [];
  for (const t of teams) {
    if (t.pinned) continue;
    const to = target.get(t.id) ?? null;
    if (to !== t.current) changed.push({ teamId: t.id, from: t.current, to });
  }
  const stale = changed.filter((c) => c.from).map((c) => c.teamId);
  if (stale.length) await tx.delete(s.osGuidance).where(and(eq(s.osGuidance.eventId, id), inArray(s.osGuidance.teamId, stale)));
  const fresh = changed.filter((c) => c.to);
  if (fresh.length)
    await tx.insert(s.osGuidance).values(fresh.map((c) => ({ eventId: id, teamId: c.teamId, mentorId: c.to!, manual: false })));
  return { plan, fingerprint, changed };
}

/** Organizer override bookkeeping: a manual unassign holds the team out of automatic assignment; assign releases it. */
export async function setMentorHold(tx: Tx, teamId: string, hold: boolean) {
  await tx
    .insert(s.osTeamProfiles)
    .values({ eventId: id, teamId, mentorHold: hold })
    .onConflictDoUpdate({ target: [s.osTeamProfiles.eventId, s.osTeamProfiles.teamId], set: { mentorHold: hold, updatedAt: new Date() } });
}
