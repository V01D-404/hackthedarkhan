import { and, count, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { DARKHAN as eventId, type Operation, stations } from '@/lib/darkhan';
import { l } from '@/lib/i18n/core';
import { schema as s, type Tx } from './db/client';
import { type Actor, requirePermission, resolveScope } from './os-access';
import { forbidden, notFound, HttpError } from './http';
import { eventNotice } from './os-notifications';
import { activeMentor, applyMentor, maxLoad, loadError } from './darkhan-mentors';
import { setMentorHold } from './darkhan-mentor-plan';
import { rolesFor } from './darkhan-access';
import { requireOperationSpace } from './darkhan-host-guard';
import { myTeam, participant, invite } from './os-projects';
import { schoolKey } from './os-enrollment';
import { taskOperation } from './darkhan-tasks';
import { legacyLogo } from './darkhan-sponsors';

export const settingsKey = eq(s.eventSettings.eventId, eventId);
export const staffQuery = (tx: Tx, role: 'mentor' | 'judge') =>
  tx
    .select({ id: s.users.id, name: s.userProfiles.displayName, skills: s.osMentors.expertise })
    .from(s.scopedRoleGrants)
    .innerJoin(s.users, eq(s.users.id, s.scopedRoleGrants.userId))
    .leftJoin(s.osMentorIntake, and(eq(s.osMentorIntake.eventId, eventId), eq(s.osMentorIntake.userId, s.users.id)))
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .leftJoin(s.osMentors, and(eq(s.osMentors.eventId, eventId), eq(s.osMentors.mentorId, s.users.id)))
    .where(
      and(
        eq(s.scopedRoleGrants.eventId, eventId),
        eq(s.scopedRoleGrants.role, role),
        role === 'mentor' ? isNotNull(s.osMentorIntake.seat) : undefined,
        isNotNull(s.users.totpEnabledAt),
        isNotNull(s.users.emailVerifiedAt),
        isNull(s.users.disabledAt),
      ),
    )
    .orderBy(s.users.id);

export async function stock(tx: Tx, teamId?: string) {
  const items = await tx.select().from(s.osStock).where(eq(s.osStock.eventId, eventId));
  const claims = await tx.select().from(s.osClaims).where(eq(s.osClaims.eventId, eventId));
  return (Object.keys(stations) as (keyof typeof stations)[]).map((kind) => {
    const total = items.find((i) => i.kind === kind)?.total ?? 0;
    const taken = claims.filter((c) => c.kind === kind);
    return { kind, total, left: total - taken.length, mine: taken.some((c) => c.teamId === teamId) };
  });
}

export async function operate(tx: Tx, actor: Actor, input: Operation) {
  requireOperationSpace(actor, input.action);
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  const [cfg] = await tx.select().from(s.eventSettings).where(settingsKey).for('update');
  if (!cfg) throw notFound();
  const actorId = actor.id;
  const conflict = (mn: string, en: string) => new HttpError(409, l(mn, en), 'unavailable');
  let subject: string = 'teamId' in input ? input.teamId : 'id' in input ? input.id : eventId;
  if (input.action === 'coach') return applyMentor(tx, actor, input);
  if (input.action === 'badge') {
    const roles = await rolesFor(tx, actor);
    const [application] = await tx
      .select({ status: s.osApplications.status })
      .from(s.osApplications)
      .where(and(eq(s.osApplications.eventId, eventId), eq(s.osApplications.userId, actorId)));
    if (roles.every((r) => r === 'app') && !application) throw forbidden();
    if (input.sponsorEmail !== undefined && !roles.includes('sponsor')) throw forbidden();
    const values = {
      discord: input.discord || null,
      printName: input.printName,
      size: input.size,
      sponsorEmail: input.sponsorEmail,
    };
    await tx
      .insert(s.osBadges)
      .values({ ...values, eventId, userId: actorId })
      .onConflictDoUpdate({ target: [s.osBadges.eventId, s.osBadges.userId], set: values });
  } else if (input.action === 'note') {
    if (!(await activeMentor(tx, actor))) throw forbidden();
    const [updated] = await tx
      .update(s.osGuidance)
      .set({ note: input.note })
      .where(
        and(
          eq(s.osGuidance.eventId, eventId),
          eq(s.osGuidance.mentorId, actorId),
          eq(s.osGuidance.teamId, input.teamId),
        ),
      )
      .returning();
    if (!updated) throw forbidden();
  } else if (input.action === 'request' || input.action === 'respond' || input.action === 'claim') {
    await participant(tx, eventId, actorId);
    const mine = await myTeam(tx, eventId, actorId);
    if (input.action === 'claim') {
      if (
        !mine ||
        (cfg.submissionDeadline && cfg.submissionDeadline <= new Date()) ||
        cfg.lifecycle !== 'EVENT_LIVE' ||
        cfg.submissionsLocked
      )
        throw forbidden();
      const item = (await stock(tx, mine.id)).find((i) => i.kind === input.kind)!;
      if (item.mine) return;
      if (item.left <= 0) throw conflict('Нөөц дууссан.', 'Out of stock.');
      await tx.insert(s.osClaims).values({ eventId, kind: input.kind, teamId: mine.id });
      subject = mine.id + '/' + input.kind;
    } else if (input.action === 'request') {
      if (mine) throw forbidden();
      const [team] = await tx
        .select()
        .from(s.osTeams)
        .where(and(eq(s.osTeams.eventId, eventId), eq(s.osTeams.id, input.teamId), eq(s.osTeams.recruiting, true)));
      if (!team?.captainId) throw notFound();
      const [used] = await tx
        .select({ n: count() })
        .from(s.osTeamMembers)
        .where(and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.teamId, input.teamId)));
      if (used.n >= cfg.maxTeamSize) throw conflict('Баг дүүрсэн.', 'Team full.');
      await tx.insert(s.osRequests).values({ eventId, teamId: input.teamId, userId: actorId }).onConflictDoNothing();
    } else {
      if (!mine || mine.captainId !== actorId) throw forbidden();
      const [request] = await tx
        .select()
        .from(s.osRequests)
        .where(and(eq(s.osRequests.id, input.id), eq(s.osRequests.teamId, mine.id), eq(s.osRequests.eventId, eventId)));
      if (!request) throw notFound();
      if (!input.accept) await tx.delete(s.osRequests).where(eq(s.osRequests.id, request.id));
      if (input.accept) await invite(tx, actor, eventId, { teamId: mine.id, userId: request.userId });
    }
  } else {
    requirePermission(actor, 'event.manage', scope);
    // Operations belong to the organizer space; an admin grant alone does not open them (orgops).
    if (!(await rolesFor(tx, actor)).includes('org')) throw forbidden();
    switch (input.action) {
      case 'briefing': {
        const [post] = await tx
          .insert(s.osBriefings)
          .values({ eventId, body: input.body })
          .onConflictDoNothing()
          .returning();
        if (!post) return;
        const opted = await tx
          .select({ id: s.osBadges.userId })
          .from(s.osBadges)
          .innerJoin(s.scopedRoleGrants, eq(s.osBadges.userId, s.scopedRoleGrants.userId))
          .where(
            and(
              eq(s.osBadges.eventId, eventId),
              eq(s.osBadges.sponsorEmail, true),
              eq(s.scopedRoleGrants.eventId, eventId),
              eq(s.scopedRoleGrants.role, 'sponsor'),
            ),
          );
        for (const recipient of opted) await eventNotice(tx, recipient.id, 'sponsor', post.id);
        subject = post.id;
        break;
      }
      case 'stock': {
        const { kind, total } = input;
        const item = (await stock(tx)).find((i) => i.kind === kind)!;
        if (total < item.total - item.left) throw conflict('Олгосон тооноос бага байна.', 'Below claimed quantity.');
        await tx
          .insert(s.osStock)
          .values({ eventId, kind, total })
          .onConflictDoUpdate({ target: [s.osStock.eventId, s.osStock.kind], set: { total } });
        subject = kind + '/' + total;
        break;
      }
      case 'mentor': {
        const { teamId, mentorId } = input;
        const [team] = await tx
          .select()
          .from(s.osTeams)
          .where(and(eq(s.osTeams.eventId, eventId), eq(s.osTeams.id, teamId)));
        if (!team) throw notFound();
        // Manual override: an unassign keeps the team out of automatic assignment until released.
        await setMentorHold(tx, teamId, !mentorId);
        if (!mentorId) await tx.delete(s.osGuidance).where(eq(s.osGuidance.teamId, teamId));
        else {
          if (!(await staffQuery(tx, 'mentor')).some((m) => m.id === mentorId)) throw forbidden();
          const all = await tx.select().from(s.osGuidance).where(eq(s.osGuidance.eventId, eventId));
          if (all.filter((g) => g.teamId !== teamId && g.mentorId === mentorId).length >= maxLoad) throw loadError();
          if (new Set([...all.filter((g) => g.teamId !== teamId).map((g) => g.mentorId), mentorId]).size > 20)
            throw conflict('20 менторын хязгаарт хүрсэн.', 'Mentor limit.');
          await tx
            .insert(s.osGuidance)
            .values({ teamId, eventId, mentorId, manual: true })
            .onConflictDoUpdate({ target: s.osGuidance.teamId, set: { mentorId, manual: true } });
        }
        break;
      }
      case 'task':
        subject = await taskOperation(tx, actor, { op: 'task-create', title: input.title, description: '', assigneeId: null, priority: 4, due: null });
        break;
      case 'school': {
        // Approved eligible local general-education schools; application answers must match one entry.
        const key = schoolKey(input.name);
        await tx.insert(s.osSchools).values({ eventId, key, name: input.name.trim().replace(/\s+/g, ' ') }).onConflictDoNothing();
        subject = key;
        break;
      }
      case 'unschool': {
        const [used] = await tx
          .select({ n: count() })
          .from(s.osApplications)
          .where(
            and(
              eq(s.osApplications.eventId, eventId),
              eq(s.osApplications.schoolKey, input.key),
              inArray(s.osApplications.status, ['submitted', 'accepted', 'waitlist']),
            ),
          );
        if (used.n) throw conflict('Энэ сургуулиас идэвхтэй хүсэлт байгаа тул хасах боломжгүй.', 'The school has active applications.');
        await tx.delete(s.osSchools).where(and(eq(s.osSchools.eventId, eventId), eq(s.osSchools.key, input.key)));
        subject = input.key;
        break;
      }
      case 'toggle':
        await taskOperation(tx, actor, { op: 'task-complete', id: input.id, done: input.done });
        break;
      case 'notice':
        await tx.update(s.eventSettings).set({ stageMessage: input.text }).where(settingsKey);
        break;
      case 'logo':
        await legacyLogo(tx, actor, input);
        subject = input.asset;
        break;
    }
  }
  await tx.insert(s.osAudit).values({ ...scope, actorId, action: 'portal_' + input.action, subject });
}
