import { and, eq, isNull, isNotNull } from 'drizzle-orm';
import { DARKHAN as id, skills, type Operation } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import type { Actor } from './os-access';
import { forbidden, HttpError } from './http';
import { l } from '@/lib/i18n/core';
import { approvedEvent } from './os-enrollment';
import { enrollmentEnabled } from './access-policy';

const intake = s.osMentorIntake;
export const mentorKey = (user: string) => and(eq(intake.eventId, id), eq(intake.userId, user));
export const mentorGrant = (a: Actor) => a.mfa && a.grants.some((g) => g.eventId === id && g.role === 'mentor');
export async function activeMentor(tx: Tx, a: Actor) {
  if (!mentorGrant(a)) return false;
  return !!(
    await tx
      .select({ seat: intake.seat })
      .from(intake)
      .where(and(mentorKey(a.id), isNotNull(intake.seat)))
  )[0];
}

// All callers hold the event settings lock. The unique 1–20 seat also enforces the bound in SQL.
export async function applyMentor(tx: Tx, a: Actor, input: Extract<Operation, { action: 'coach' }>) {
  const [old] = await tx.select().from(intake).where(mentorKey(a.id));
  if (old?.seat || old?.full) return;
  const [cfg] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
  const [form] = await tx.select().from(s.osForms).where(eq(s.osForms.eventId, id));
  if (
    !enrollmentEnabled() ||
    !form?.open ||
    form.revision !== input.revision ||
    cfg.lifecycle !== 'REGISTRATION_OPEN' ||
    !(await approvedEvent(tx, form.policyVersion))
  )
    throw forbidden();
  const [builder] = await tx
    .select({ user: s.osApplications.userId })
    .from(s.osApplications)
    .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, a.id)));
  if (builder) throw forbidden();
  const [person] = await tx
    .select({ mfa: s.users.totpEnabledAt })
    .from(s.users)
    .where(and(eq(s.users.id, a.id), isNotNull(s.users.emailVerifiedAt), isNull(s.users.disabledAt)));
  if (!person) throw forbidden();
  const eligible = !!person.mfa && mentorGrant(a);
  const taken = await tx
    .select({ seat: intake.seat })
    .from(intake)
    .where(and(eq(intake.eventId, id), isNotNull(intake.seat)));
  const seat = eligible
    ? (Array.from({ length: 20 }, (_, i) => i + 1).find((i) => !taken.some((t) => t.seat === i)) ?? null)
    : null;
  const full = eligible && !seat;
  const values = {
    seat,
    full,
    expertise: input.expertise,
    bio: input.bio,
    policyVersion: form.policyVersion,
    adultConfirmed: true,
  };
  await tx
    .insert(intake)
    .values({ ...values, eventId: id, userId: a.id })
    .onConflictDoUpdate({ target: [intake.eventId, intake.userId], set: values });
  const profile = { printName: input.printName, size: input.size ?? null, discord: input.discord ?? null };
  await tx
    .insert(s.osBadges)
    .values({ ...profile, userId: a.id, eventId: id })
    .onConflictDoUpdate({ target: [s.osBadges.eventId, s.osBadges.userId], set: profile });
  if (seat) {
    const data = { bio: input.bio, expertise: input.expertise };
    await tx
      .insert(s.osMentors)
      .values({ ...data, mentorId: a.id, eventId: id })
      .onConflictDoUpdate({ target: [s.osMentors.eventId, s.osMentors.mentorId], set: data });
    await balance(tx);
  }
  await tx.insert(s.osAudit).values({
    actorId: a.id,
    eventId: id,
    subject: a.id,
    action: seat ? 'mentor_admitted' : full ? 'mentor_full' : 'mentor_interest',
  });
}
/** Fixed HTD 2027 rule: one mentor supports at most two teams. */
export const maxLoad = 2;
export const loadError = () =>
  new HttpError(409, l('Ментор хамгийн ихдээ 2 багт зөвлөнө.', 'A mentor can support at most two teams.'), 'mentor_limit');

export async function balance(tx: Tx) {
  const mentors = await tx
    .select({ id: intake.userId, expertise: s.osMentors.expertise })
    .from(intake)
    .innerJoin(
      s.scopedRoleGrants,
      and(
        eq(s.scopedRoleGrants.userId, intake.userId),
        eq(s.scopedRoleGrants.eventId, id),
        eq(s.scopedRoleGrants.role, 'mentor'),
      ),
    )
    .innerJoin(s.osMentors, and(eq(s.osMentors.mentorId, intake.userId), eq(s.osMentors.eventId, id)))
    .innerJoin(s.users, eq(s.users.id, intake.userId))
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
  if (!mentors.length) return;
  const teams = await tx
    .select({
      team: s.osTeams.id,
      skill: s.osTeams.skill,
      mentor: s.osGuidance.mentorId,
      manual: s.osGuidance.manual,
      note: s.osGuidance.note,
    })
    .from(s.osTeams)
    .leftJoin(s.osGuidance, eq(s.osTeams.id, s.osGuidance.teamId))
    .where(and(eq(s.osTeams.eventId, id), isNotNull(s.osTeams.captainId)))
    .orderBy(s.osTeams.createdAt, s.osTeams.id);
  const [config] = await tx
    .select({ order: s.eventSettings.skillOrder })
    .from(s.eventSettings)
    .where(eq(s.eventSettings.eventId, id));
  const pinned = (t: (typeof teams)[number]) => !!t.manual || !!t.note;
  const load = new Map(mentors.map((m) => [m.id, teams.filter((t) => t.mentor === m.id && pinned(t)).length]));
  for (const team of teams) {
    if (pinned(team)) continue;
    const rank = (m: (typeof mentors)[number]) => {
      const n = load.get(m.id)!;
      const index = skills.findIndex((v) => v === team.skill);
      const related = config.order?.[index];
      return (
        10 * n -
        (team.skill && m.expertise.includes(team.skill)
          ? 12
          : related !== undefined && m.expertise.includes(skills[related])
            ? 1
            : 0)
      );
    };
    const best = mentors.filter((m) => load.get(m.id)! < maxLoad).sort((a, b) => rank(a) - rank(b))[0];
    if (!best) break;
    load.set(best.id, load.get(best.id)! + 1);
    if (team.mentor !== best.id)
      await tx
        .insert(s.osGuidance)
        .values({ eventId: id, teamId: team.team, mentorId: best.id })
        .onConflictDoUpdate({ target: s.osGuidance.teamId, set: { mentorId: best.id } });
  }
}
