// HACK THE DARKHAN 2027 team formation and mentor coverage (official rules §3 and §7).
// - Discovery: accepted builders see teams with free places (name, category, member skills, wanted skills, size).
//   Solo students are listed only after opting in («Баг хайж байна» plan or the explicit toggle). No contacts,
//   schools or names are ever returned to students: other students appear as queue numbers with one skill.
// - Joining always ends with the student's own action: accepting an invitation (captain invite, or a captain-approved
//   join request) or accepting an organizer suggestion. Suggested teams form only when every member accepted.
// - Mentors: deterministic preview/apply (src/server/darkhan-mentor-plan.ts), manual overrides preserved.
// Every write takes the event_settings row lock first; DB triggers (team_limit, team_full, mentor_limit,
// mentor_pool) are the second line of defence.
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { DARKHAN as id, display } from '@/lib/darkhan';
import { l } from '@/lib/i18n/core';
import type { TeamsAction } from '@/lib/teams-contract';
import { schema as s, type Tx } from './db/client';
import { forbidden, HttpError, notFound } from './http';
import { can, requirePermission, resolveScope, type Actor, type ResolvedScope } from './os-access';
import { enqueueNotice } from './os-notifications';
import { activeMentor } from './darkhan-mentors';
import { rolesFor } from './darkhan-access';
import { applyMentorPlan, computePlan, eligibleMentors, planTeams, setMentorHold, type TeamRow } from './darkhan-mentor-plan';
import { ensureTeamChannel, teamChannelId, teamMentor } from './darkhan-team-chat';
import { SEEKING_PLAN, TEAM_MAX, TEAMS_MAX, isSkill, recommendStudents, recommendTeams, type TeamCard } from './team-match';

const app = s.osApplications,
  m = s.osTeamMembers,
  r = s.osRequests,
  inv = s.osTeamInvites,
  sg = s.osTeamSuggestions,
  sm = s.osTeamSuggestionMembers;
type Settings = typeof s.eventSettings.$inferSelect;
const conflict = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const queueLabel = (queue: number | null | undefined) => '№ ' + (queue ?? '—');
const nameLabel = (name: unknown, fallback: string) =>
  typeof name === 'string' && display.safeParse(name).success ? name.trim() : fallback;
const maxSize = (cfg: Settings) => Math.min(cfg.maxTeamSize, TEAM_MAX);
const teamCap = (cfg: Settings) => Math.min(cfg.teamLimit ?? TEAMS_MAX, TEAMS_MAX);

async function settings(tx: Tx, lock = false) {
  const query = tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
  const [cfg] = lock ? await query.for('update') : await query;
  if (!cfg) throw notFound();
  return cfg;
}
async function audit(tx: Tx, scope: ResolvedScope, actorId: string, action: string, subject: string, detail?: string) {
  await tx.insert(s.osAudit).values({ ...scope, actorId, action, subject, detail });
}

/** Accepted builder (participant) of the event, or null. */
async function builder(tx: Tx, userId: string) {
  const [row] = await tx
    .select({ queue: app.queueNo, answers: app.answers })
    .from(app)
    .where(and(eq(app.eventId, id), eq(app.userId, userId), eq(app.status, 'accepted')));
  return row ?? null;
}
async function requireBuilder(tx: Tx, actor: Actor) {
  const row = await builder(tx, actor.id);
  if (!row) throw forbidden();
  return row;
}
async function teamOf(tx: Tx, userId: string) {
  const [row] = await tx
    .select({ team: s.osTeams })
    .from(m)
    .innerJoin(s.osTeams, and(eq(s.osTeams.eventId, m.eventId), eq(s.osTeams.id, m.teamId)))
    .where(and(eq(m.eventId, id), eq(m.userId, userId)));
  return row?.team ?? null;
}
async function captainOf(tx: Tx, actor: Actor) {
  await requireBuilder(tx, actor);
  const team = await teamOf(tx, actor.id);
  if (!team || team.captainId !== actor.id) throw forbidden();
  return team;
}
async function formedTeams(tx: Tx) {
  const [row] = await tx.select({ n: count() }).from(s.osTeams).where(and(eq(s.osTeams.eventId, id), isNotNull(s.osTeams.captainId)));
  return row.n;
}
async function teamSize(tx: Tx, teamId: string) {
  const [row] = await tx.select({ n: count() }).from(m).where(and(eq(m.eventId, id), eq(m.teamId, teamId)));
  return row.n;
}

/** Accepted, team-less students who opted in to discovery. `name` is for organizers only. */
async function seekers(tx: Tx) {
  const rows = await tx
    .select({ id: app.userId, queue: app.queueNo, answers: app.answers, visible: s.osTeamSeekers.visible })
    .from(app)
    .leftJoin(s.osTeamSeekers, and(eq(s.osTeamSeekers.eventId, app.eventId), eq(s.osTeamSeekers.userId, app.userId)))
    .leftJoin(m, and(eq(m.eventId, app.eventId), eq(m.userId, app.userId)))
    .where(and(eq(app.eventId, id), eq(app.status, 'accepted'), isNull(m.userId)))
    .orderBy(app.queueNo, app.userId);
  return rows
    .filter((x) => (x.visible ?? x.answers.plan === SEEKING_PLAN) && isSkill(x.answers.skill))
    .map((x) => ({ id: x.id, queue: x.queue ?? 0, skill: x.answers.skill, name: x.answers.name }));
}
async function pendingSuggestionMembers(tx: Tx) {
  const rows = await tx
    .select({ user: sm.userId })
    .from(sm)
    .innerJoin(sg, eq(sg.id, sm.suggestionId))
    .where(and(eq(sg.eventId, id), eq(sg.state, 'pending')));
  return new Set(rows.map((x) => x.user));
}
const card = (t: TeamRow, max: number): TeamCard => ({
  id: t.id,
  category: t.category,
  present: t.present,
  wanted: t.wanted,
  size: t.size,
  max,
});
async function suggestionsFor(tx: Tx, filter: { userId?: string; limit: number }) {
  const base = tx
    .select({ id: sg.id, name: sg.name, category: sg.category, state: sg.state, reason: sg.reason, createdAt: sg.createdAt })
    .from(sg);
  const rows = filter.userId
    ? await base
        .innerJoin(sm, eq(sm.suggestionId, sg.id))
        .where(and(eq(sg.eventId, id), eq(sm.userId, filter.userId)))
        .orderBy(desc(sg.createdAt), sg.id)
        .limit(filter.limit)
    : await base.where(eq(sg.eventId, id)).orderBy(desc(sg.createdAt), sg.id).limit(filter.limit);
  if (!rows.length) return [];
  const members = await tx
    .select({ suggestion: sm.suggestionId, user: sm.userId, position: sm.position, answer: sm.answer, queue: app.queueNo, answers: app.answers })
    .from(sm)
    .leftJoin(app, and(eq(app.eventId, id), eq(app.userId, sm.userId)))
    .where(inArray(sm.suggestionId, rows.map((x) => x.id)))
    .orderBy(sm.position);
  return rows.map((x) => ({
    ...x,
    members: members
      .filter((y) => y.suggestion === x.id)
      .map((y) => ({
        userId: y.user,
        label: queueLabel(y.queue),
        name: nameLabel(y.answers?.name, queueLabel(y.queue)),
        skill: isSkill(y.answers?.skill) ? y.answers!.skill : '',
        answer: y.answer,
        captain: y.position === 0,
      })),
  }));
}
async function nameTaken(tx: Tx, name: string) {
  const key = name.trim().toLowerCase();
  const [team] = await tx
    .select({ id: s.osTeams.id })
    .from(s.osTeams)
    .where(and(eq(s.osTeams.eventId, id), sql`lower(${s.osTeams.name}) = ${key}`));
  const [pending] = await tx
    .select({ id: sg.id })
    .from(sg)
    .where(and(eq(sg.eventId, id), eq(sg.state, 'pending'), sql`lower(${sg.name}) = ${key}`));
  return !!team || !!pending;
}
async function people(tx: Tx, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await tx
    .select({ id: s.users.id, name: s.userProfiles.displayName, badge: s.osBadges.printName })
    .from(s.users)
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .leftJoin(s.osBadges, and(eq(s.osBadges.eventId, id), eq(s.osBadges.userId, s.users.id)))
    .where(inArray(s.users.id, ids));
  return new Map(rows.map((x) => [x.id, nameLabel(x.badge, nameLabel(x.name, '№ ' + x.id.slice(0, 8)))]));
}

// ───────────── views ─────────────

export async function builderView(tx: Tx, actor: Actor) {
  const me = await requireBuilder(tx, actor);
  const cfg = await settings(tx);
  const max = maxSize(cfg);
  const all = await planTeams(tx);
  const [pref] = await tx
    .select({ visible: s.osTeamSeekers.visible })
    .from(s.osTeamSeekers)
    .where(and(eq(s.osTeamSeekers.eventId, id), eq(s.osTeamSeekers.userId, actor.id)));
  const byPlan = me.answers.plan === SEEKING_PLAN;
  const skill = isSkill(me.answers.skill) ? me.answers.skill : null;
  const mine = await teamOf(tx, actor.id);
  const base = {
    queue: me.queue,
    skill,
    visible: pref ? pref.visible : byPlan,
    visibleByPlan: !pref && byPlan,
    formed: all.length,
    limit: teamCap(cfg),
    max,
  };
  if (!mine) {
    const open = all.filter((t) => t.recruiting && t.captainId && t.size < max);
    const requested = new Set(
      (await tx.select({ team: r.teamId }).from(r).where(and(eq(r.eventId, id), eq(r.userId, actor.id)))).map((x) => x.team),
    );
    const recommendations = skill ? recommendTeams({ skill }, open.map((t) => card(t, max))) : [];
    return {
      ...base,
      mine: null,
      discover: open.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        present: t.present,
        wanted: t.wanted,
        size: t.size,
        left: max - t.size,
        requested: requested.has(t.id),
      })),
      recommendations: recommendations.map((p) => ({ teamId: p.item.id, reasons: p.reasons })),
      suggestions: (await suggestionsFor(tx, { userId: actor.id, limit: 5 })).map((x) => ({
        ...x,
        // Students see other members as queue numbers only.
        members: x.members.map(({ label, skill, answer, captain, userId }) => ({ label, skill, answer, captain, me: userId === actor.id })),
      })),
    };
  }
  const row = all.find((t) => t.id === mine.id);
  const captain = mine.captainId === actor.id;
  const size = row?.size ?? (await teamSize(tx, mine.id));
  let candidates: { userId: string; label: string; skill: string; reasons: string[]; invited: boolean }[] = [];
  let invites: { id: string; label: string; expiresAt: Date }[] = [];
  if (captain) {
    const sent = await tx
      .select({ id: inv.id, user: inv.userId, expiresAt: inv.expiresAt, queue: app.queueNo })
      .from(inv)
      .leftJoin(app, and(eq(app.eventId, id), eq(app.userId, inv.userId)))
      .where(and(eq(inv.eventId, id), eq(inv.teamId, mine.id), eq(inv.state, 'pending'), gt(inv.expiresAt, new Date())))
      .orderBy(inv.createdAt);
    invites = sent.map((x) => ({ id: x.id, label: queueLabel(x.queue), expiresAt: x.expiresAt }));
    if (row && size < max) {
      const pool = (await seekers(tx)).map((x) => ({ id: x.id, skill: x.skill, order: x.queue }));
      const ranked = recommendStudents(card(row, max), pool, pool.length);
      const rest = pool.filter((x) => !ranked.some((y) => y.item.id === x.id));
      candidates = [...ranked.map((y) => ({ seeker: y.item, reasons: y.reasons })), ...rest.map((x) => ({ seeker: x, reasons: [] }))]
        .slice(0, 50)
        .map(({ seeker, reasons }) => ({
          userId: seeker.id,
          label: queueLabel(seeker.order),
          skill: seeker.skill,
          reasons,
          invited: sent.some((x) => x.user === seeker.id),
        }));
    }
  }
  return {
    ...base,
    mine: {
      id: mine.id,
      name: mine.name,
      captain,
      recruiting: mine.recruiting,
      category: row?.category ?? null,
      planned: row?.planned ?? null,
      present: row?.present ?? [],
      wanted: row?.wanted ?? [],
      size,
      left: Math.max(0, max - size),
      channelId: await teamChannelId(tx, mine.id),
      candidates,
      invites,
    },
    discover: [],
    recommendations: [],
    suggestions: [],
  };
}

/** Organizer space only: event.manage plus the organizer role (an admin grant alone does not open operations). */
async function requireOrganizer(tx: Tx, actor: Actor, scope: ResolvedScope) {
  requirePermission(actor, 'event.manage', scope);
  if (!(await rolesFor(tx, actor)).includes('org')) throw forbidden();
}
async function organizer(tx: Tx, actor: Actor) {
  const scope = await resolveScope(tx, { kind: 'event', id });
  await requireOrganizer(tx, actor, scope);
  return scope;
}

export async function orgView(tx: Tx, actor: Actor) {
  await organizer(tx, actor);
  const cfg = await settings(tx);
  const teams = await planTeams(tx);
  const mentors = await eligibleMentors(tx);
  const busy = await pendingSuggestionMembers(tx);
  const names = await people(tx, mentors.map((x) => x.id));
  const channels = await tx
    .select({ id: s.osChatChannels.id, team: s.osChatChannels.teamId })
    .from(s.osChatChannels)
    .where(and(eq(s.osChatChannels.eventId, id), eq(s.osChatChannels.kind, 'team')));
  const msg = s.osChatMessages,
    rep = s.osChatReports,
    ch = s.osChatChannels;
  const reports = await tx
    .select({
      id: rep.id,
      channelId: rep.channelId,
      messageId: rep.messageId,
      reason: rep.reason,
      createdAt: rep.createdAt,
      text: msg.text,
      authorId: msg.authorId,
      team: ch.name,
      author: s.userProfiles.displayName,
    })
    .from(rep)
    .innerJoin(msg, eq(msg.id, rep.messageId))
    .innerJoin(ch, eq(ch.id, rep.channelId))
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, msg.authorId))
    .where(and(eq(ch.eventId, id), eq(ch.kind, 'team'), isNull(rep.resolvedAt), isNull(msg.hiddenAt)))
    .orderBy(rep.createdAt, rep.id)
    .limit(50);
  return {
    limits: { teams: teamCap(cfg), max: maxSize(cfg), mentorTeams: 2, mentors: 20 },
    seekers: (await seekers(tx)).map((x) => ({
      userId: x.id,
      label: queueLabel(x.queue),
      name: nameLabel(x.name, queueLabel(x.queue)),
      skill: x.skill,
      suggested: busy.has(x.id),
    })),
    suggestions: await suggestionsFor(tx, { limit: 50 }),
    coverage: teams.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      size: t.size,
      mentorId: t.current,
      mentor: t.current ? (names.get(t.current) ?? '№ ' + t.current.slice(0, 8)) : null,
      manual: t.manual,
      noted: t.noted,
      hold: t.hold,
      channelId: channels.find((c) => c.team === t.id)?.id ?? null,
    })),
    mentors: mentors.map((x) => ({
      id: x.id,
      name: names.get(x.id) ?? '№ ' + x.id.slice(0, 8),
      skills: x.skills,
      categories: x.categories,
      load: teams.filter((t) => t.current === x.id).length,
    })),
    reports: reports.map(({ author, ...x }) => ({ ...x, author: nameLabel(author, 'Гишүүн') })),
  };
}

export async function planView(tx: Tx, actor: Actor) {
  await organizer(tx, actor);
  const { plan, fingerprint, teams, mentors } = await computePlan(tx);
  const names = await people(tx, mentors.map((x) => x.id));
  const team = (teamId: string) => teams.find((t) => t.id === teamId)?.name ?? teamId.slice(0, 8);
  const mentor = (mentorId: string) => names.get(mentorId) ?? '№ ' + mentorId.slice(0, 8);
  return {
    fingerprint,
    pairs: plan.pairs.map((p) => ({ ...p, team: team(p.teamId), mentor: mentor(p.mentorId) })),
    pinned: plan.pinned.map((p) => ({ ...p, team: team(p.teamId), mentor: mentor(p.mentorId) })),
    held: plan.held.map((teamId) => ({ teamId, team: team(teamId) })),
    uncovered: plan.uncovered.map((teamId) => ({ teamId, team: team(teamId) })),
    changes: plan.pairs.filter((p) => !p.kept).length +
      teams.filter((t) => !t.pinned && t.current && !plan.pairs.some((p) => p.teamId === t.id)).length,
    mentors: mentors.length,
  };
}

export async function mentorView(tx: Tx, actor: Actor) {
  if (!(await activeMentor(tx, actor))) throw forbidden();
  const teams = (await planTeams(tx)).filter((t) => t.current === actor.id);
  const [focus] = await tx
    .select({ categories: s.osMentorFocus.categories })
    .from(s.osMentorFocus)
    .where(and(eq(s.osMentorFocus.eventId, id), eq(s.osMentorFocus.mentorId, actor.id)));
  const out = [];
  for (const t of teams)
    out.push({
      id: t.id,
      name: t.name,
      category: t.category,
      present: t.present,
      wanted: t.wanted,
      size: t.size,
      channelId: await teamChannelId(tx, t.id),
    });
  return { teams: out, categories: focus?.categories ?? [] };
}

// ───────────── writes ─────────────

async function cancelSuggestion(tx: Tx, scope: ResolvedScope, actorId: string, suggestionId: string, reason: string) {
  await tx.update(sg).set({ state: 'cancelled', reason, decidedAt: new Date() }).where(and(eq(sg.id, suggestionId), eq(sg.state, 'pending')));
  await audit(tx, scope, actorId, 'team_suggestion_cancelled', suggestionId, reason);
  const members = await tx.select({ user: sm.userId }).from(sm).where(eq(sm.suggestionId, suggestionId));
  for (const x of members)
    await enqueueNotice(tx, x.user, 'team_suggestion', l('Санал болгосон баг бүрдсэнгүй.', 'The suggested team was not formed.'));
  return { state: 'cancelled' as const, reason };
}

/** Forms a suggested team once every member accepted. Caller holds the event_settings lock. */
async function formSuggestion(tx: Tx, scope: ResolvedScope, cfg: Settings, actorId: string, suggestion: typeof sg.$inferSelect) {
  const members = await tx.select().from(sm).where(eq(sm.suggestionId, suggestion.id)).orderBy(sm.position);
  if (members.some((x) => x.answer !== 'accepted')) return { state: 'pending' as const };
  for (const x of members)
    if (!(await builder(tx, x.userId)) || (await teamOf(tx, x.userId)))
      return cancelSuggestion(tx, scope, actorId, suggestion.id, 'member_unavailable');
  if (members.length > maxSize(cfg)) return cancelSuggestion(tx, scope, actorId, suggestion.id, 'team_full');
  if ((await formedTeams(tx)) >= teamCap(cfg)) return cancelSuggestion(tx, scope, actorId, suggestion.id, 'team_limit');
  const [team] = await tx
    .insert(s.osTeams)
    .values({ eventId: id, name: suggestion.name, recruiting: false, captainId: members[0].userId })
    .onConflictDoNothing()
    .returning();
  if (!team) return cancelSuggestion(tx, scope, actorId, suggestion.id, 'team_name');
  await tx.insert(s.osTeamProfiles).values({ eventId: id, teamId: team.id, category: suggestion.category, wanted: [] });
  await tx.insert(m).values(members.map((x) => ({ eventId: id, teamId: team.id, userId: x.userId })));
  await tx.delete(r).where(and(eq(r.eventId, id), inArray(r.userId, members.map((x) => x.userId))));
  await ensureTeamChannel(tx, team.id, team.name);
  await tx.update(sg).set({ state: 'formed', teamId: team.id, decidedAt: new Date() }).where(eq(sg.id, suggestion.id));
  await audit(tx, scope, actorId, 'team_created', team.id, 'suggestion:' + suggestion.id);
  await audit(tx, scope, actorId, 'team_suggestion_formed', suggestion.id, team.id);
  await applyMentorPlan(tx);
  for (const x of members)
    await enqueueNotice(tx, x.userId, 'team_suggestion', l('Санал болгосон баг бүрдлээ.', 'The suggested team was formed.'));
  return { state: 'formed' as const, teamId: team.id };
}

export async function teamsAct(tx: Tx, actor: Actor, input: TeamsAction) {
  const scope = await resolveScope(tx, { kind: 'event', id });
  const cfg = await settings(tx, true);
  switch (input.action) {
    case 'visible': {
      await requireBuilder(tx, actor);
      await tx
        .insert(s.osTeamSeekers)
        .values({ eventId: id, userId: actor.id, visible: input.visible })
        .onConflictDoUpdate({
          target: [s.osTeamSeekers.eventId, s.osTeamSeekers.userId],
          set: { visible: input.visible, updatedAt: new Date() },
        });
      await audit(tx, scope, actor.id, input.visible ? 'team_seeker_visible' : 'team_seeker_hidden', actor.id);
      return { visible: input.visible };
    }
    case 'profile': {
      const team = await captainOf(tx, actor);
      const values = { wanted: input.wanted, category: input.category, updatedAt: new Date() };
      await tx
        .insert(s.osTeamProfiles)
        .values({ ...values, eventId: id, teamId: team.id })
        .onConflictDoUpdate({ target: [s.osTeamProfiles.eventId, s.osTeamProfiles.teamId], set: values });
      await tx
        .update(s.osTeams)
        .set({ recruiting: input.recruiting, skill: input.wanted[0] ?? null })
        .where(and(eq(s.osTeams.eventId, id), eq(s.osTeams.id, team.id)));
      await audit(tx, scope, actor.id, 'team_profile_saved', team.id);
      return { ok: true };
    }
    case 'invite': {
      const team = await captainOf(tx, actor);
      if (input.userId === actor.id) throw forbidden();
      if ((await teamSize(tx, team.id)) >= maxSize(cfg)) throw conflict('team_full', 'Баг дүүрсэн байна.', 'The team is full.');
      // Only opted-in, accepted, team-less students can be invited; anyone else is indistinguishable from "not found".
      if (!(await seekers(tx)).some((x) => x.id === input.userId)) throw notFound();
      const key = and(eq(inv.eventId, id), eq(inv.teamId, team.id), eq(inv.userId, input.userId));
      const [old] = await tx.select().from(inv).where(key);
      if (old?.state === 'pending' && old.expiresAt > new Date()) return { id: old.id };
      const expiresAt = new Date(Date.now() + 7 * 86400_000);
      const [row] = await tx
        .insert(inv)
        .values({ eventId: id, teamId: team.id, userId: input.userId, expiresAt })
        .onConflictDoUpdate({ target: [inv.eventId, inv.teamId, inv.userId], set: { expiresAt, state: 'pending' } })
        .returning();
      await audit(tx, scope, actor.id, 'team_invited', row.id, 'captain');
      await enqueueNotice(tx, input.userId, 'team_invitation', l('Эвентийн багаас урилга ирсэн.', 'You received an event team invitation.'));
      return { id: row.id };
    }
    case 'uninvite': {
      const team = await captainOf(tx, actor);
      const [row] = await tx
        .delete(inv)
        .where(and(eq(inv.id, input.invitationId), eq(inv.eventId, id), eq(inv.teamId, team.id), eq(inv.state, 'pending')))
        .returning({ id: inv.id });
      if (!row) throw notFound();
      await audit(tx, scope, actor.id, 'team_invite_withdrawn', row.id);
      return { ok: true };
    }
    case 'unrequest': {
      await requireBuilder(tx, actor);
      const [row] = await tx
        .delete(r)
        .where(and(eq(r.eventId, id), eq(r.teamId, input.teamId), eq(r.userId, actor.id)))
        .returning({ id: r.id });
      if (!row) throw notFound();
      await audit(tx, scope, actor.id, 'team_request_withdrawn', input.teamId);
      return { ok: true };
    }
    case 'suggest': {
      await requireOrganizer(tx, actor, scope);
      if (input.members.length > maxSize(cfg)) throw conflict('team_full', 'Багт хамгийн ихдээ 4 хүн.', 'At most four members.');
      if ((await formedTeams(tx)) >= teamCap(cfg))
        throw conflict('team_limit', '40 багийн хязгаарт хүрсэн.', 'The 40-team limit is reached.');
      if (await nameTaken(tx, input.name)) throw conflict('team_name', 'Багийн нэр ашиглагдаж байна.', 'That team name is already in use.');
      const pool = new Set((await seekers(tx)).map((x) => x.id));
      const busy = await pendingSuggestionMembers(tx);
      if (input.members.some((u) => !pool.has(u) || busy.has(u)))
        throw conflict(
          'member_unavailable',
          'Зөвхөн баг хайж буй, багт ороогүй, өөр саналд ороогүй сурагчдыг сонгоно.',
          'Only opted-in solo students without another pending suggestion can be suggested.',
        );
      const [row] = await tx
        .insert(sg)
        .values({ eventId: id, name: input.name.trim(), category: input.category, createdBy: actor.id })
        .returning();
      await tx.insert(sm).values(input.members.map((userId, position) => ({ suggestionId: row.id, userId, position })));
      await audit(tx, scope, actor.id, 'team_suggested', row.id, String(input.members.length));
      for (const userId of input.members)
        await enqueueNotice(
          tx,
          userId,
          'team_suggestion',
          l('Зохион байгуулагч танд баг санал болголоо. Зөвшөөрөх эсэхээ сонгоно уу.', 'Organizers suggested a team for you. Please accept or decline.'),
        );
      return { id: row.id };
    }
    case 'answer': {
      await requireBuilder(tx, actor);
      const [row] = await tx
        .select({ suggestion: sg, answer: sm.answer })
        .from(sm)
        .innerJoin(sg, eq(sg.id, sm.suggestionId))
        .where(and(eq(sm.suggestionId, input.suggestionId), eq(sm.userId, actor.id), eq(sg.eventId, id)));
      if (!row) throw notFound();
      const want = input.accept ? 'accepted' : 'declined';
      if (row.suggestion.state !== 'pending') {
        if (row.answer === want) return { state: row.suggestion.state };
        throw conflict('suggestion_closed', 'Санал хаагдсан байна.', 'The suggestion is closed.');
      }
      if (input.accept && (await teamOf(tx, actor.id))) throw conflict('already_on_team', 'Та багт бүртгэлтэй байна.', 'You already belong to a team.');
      await tx
        .update(sm)
        .set({ answer: want, answeredAt: new Date() })
        .where(and(eq(sm.suggestionId, row.suggestion.id), eq(sm.userId, actor.id)));
      await audit(tx, scope, actor.id, 'team_suggestion_' + want, row.suggestion.id);
      if (!input.accept) return cancelSuggestion(tx, scope, actor.id, row.suggestion.id, 'declined');
      return formSuggestion(tx, scope, cfg, actor.id, row.suggestion);
    }
    case 'withdraw': {
      await requireOrganizer(tx, actor, scope);
      const [row] = await tx.select().from(sg).where(and(eq(sg.id, input.suggestionId), eq(sg.eventId, id)));
      if (!row) throw notFound();
      if (row.state !== 'pending') throw conflict('suggestion_closed', 'Санал хаагдсан байна.', 'The suggestion is closed.');
      return cancelSuggestion(tx, scope, actor.id, row.id, 'withdrawn');
    }
    case 'apply': {
      await requireOrganizer(tx, actor, scope);
      const before = await computePlan(tx);
      if (before.fingerprint !== input.fingerprint)
        throw conflict('plan_stale', 'Мэдээлэл өөрчлөгдсөн. Дахин урьдчилан харна уу.', 'The data changed. Preview again.');
      const result = await applyMentorPlan(tx);
      for (const c of result.changed) await audit(tx, scope, actor.id, 'mentor_auto_assigned', c.teamId, (c.from ?? '-') + '→' + (c.to ?? '-'));
      await audit(tx, scope, actor.id, 'mentor_plan_applied', result.fingerprint, `changed=${result.changed.length};uncovered=${result.plan.uncovered.length}`);
      return { changed: result.changed.length, uncovered: result.plan.uncovered };
    }
    case 'release': {
      await requireOrganizer(tx, actor, scope);
      const [team] = await tx.select({ id: s.osTeams.id }).from(s.osTeams).where(and(eq(s.osTeams.eventId, id), eq(s.osTeams.id, input.teamId)));
      if (!team) throw notFound();
      await setMentorHold(tx, team.id, false);
      await tx.update(s.osGuidance).set({ manual: false }).where(eq(s.osGuidance.teamId, team.id));
      await audit(tx, scope, actor.id, 'mentor_override_released', team.id);
      return { ok: true };
    }
    case 'channel': {
      let team: { id: string; name: string } | null = null;
      if (input.teamId) {
        const [row] = await tx
          .select({ id: s.osTeams.id, name: s.osTeams.name })
          .from(s.osTeams)
          .where(and(eq(s.osTeams.eventId, id), eq(s.osTeams.id, input.teamId)));
        if (!row) throw notFound();
        const ref = { kind: 'team', eventId: id, teamId: row.id };
        const own = (await teamOf(tx, actor.id))?.id === row.id && !!(await builder(tx, actor.id));
        if (!own && !can(actor, 'event.manage', scope) && !(await teamMentor(tx, ref, actor.id))) throw notFound();
        team = row;
      } else {
        await requireBuilder(tx, actor);
        team = await teamOf(tx, actor.id);
        if (!team) throw notFound();
      }
      return { channelId: await ensureTeamChannel(tx, team.id, team.name) };
    }
    case 'focus': {
      if (!(await activeMentor(tx, actor))) throw forbidden();
      await tx
        .insert(s.osMentorFocus)
        .values({ eventId: id, mentorId: actor.id, categories: input.categories })
        .onConflictDoUpdate({ target: [s.osMentorFocus.eventId, s.osMentorFocus.mentorId], set: { categories: input.categories } });
      await audit(tx, scope, actor.id, 'mentor_focus_saved', actor.id);
      return { ok: true };
    }
  }
}
