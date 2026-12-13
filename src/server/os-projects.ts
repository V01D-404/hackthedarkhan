import {balance} from './darkhan-mentors';
import { DARKHAN,display } from '@/lib/darkhan';
import { contactInDetails, missingDetails } from '@/lib/darkhan-hardware';
import { and, asc, count, desc, eq, gt, isNotNull } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { invitationInput, invitationResponse, projectUpdate, submissionSettingsInput, taskInput, teamInput } from '@/lib/os-contract';
import { enqueueNotice } from './os-notifications';
import { EVENT_ID, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { requirePermission, resolveScope, type Actor } from './os-access';

const conflict = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);

/** HTD 2027 draft rules: no contact details in §9 fields; a submitted category changes only via an approved request. */
function projectGuard(current: typeof s.osProjects.$inferSelect | null, input: z.infer<typeof projectUpdate>) {
  if (contactInDetails(input.details)) throw bad(l('Төслийн мэдээлэлд имэйл, утасны дугаар бүү бичээрэй.', 'Do not put emails or phone numbers in the project.'), 'contact_details');
  if (current?.booth && current.category && input.category !== undefined && input.category !== current.category) {
    throw conflict('category_locked', 'Илгээсэн төслийн чиглэлийг зөвхөн зохион байгуулагчийн зөвшөөрлөөр нэг удаа солино.', 'A submitted category changes only once, with organizer approval.');
  }
}

async function eventScope(tx: Tx, id: string) {
  if (id === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id });
}

async function settings(tx: Tx, id: string) {
  const [row] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id)).for('update');
  if (!row) throw notFound();
  return row;
}

export async function participant(tx: Tx, eventId: string, userId: string) {
  const [record] = await tx.select({ status: s.osApplications.status }).from(s.osApplications).where(and(
    eq(s.osApplications.eventId, eventId), eq(s.osApplications.userId, userId),
  ));
  if (record?.status !== 'accepted') throw forbidden();
}

export async function myTeam(tx: Tx, eventId: string, userId: string) {
  const [record] = await tx.select({ team: s.osTeams }).from(s.osTeamMembers).innerJoin(s.osTeams, and(
    eq(s.osTeamMembers.teamId, s.osTeams.id), eq(s.osTeamMembers.eventId, s.osTeams.eventId),
  )).where(and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.userId, userId)));
  return record?.team ?? null;
}

async function project(tx: Tx, eventId: string, teamId: string) {
  return (await tx.select().from(s.osProjects)
    .where(and(eq(s.osProjects.eventId, eventId), eq(s.osProjects.teamId, teamId))))[0] ?? null;
}

export async function teams(tx: Tx, actor: Actor, eventId: string, cursor?: string) {
  await eventScope(tx, eventId);
  await participant(tx, eventId, actor.id);
  const mine = await myTeam(tx, eventId, actor.id);
  const items = await tx.select({ id: s.osTeams.id, name: s.osTeams.name }).from(s.osTeams).where(and(
    eq(s.osTeams.eventId, eventId), eq(s.osTeams.recruiting, true), isNotNull(s.osTeams.captainId),
    cursor ? gt(s.osTeams.id, cursor) : undefined,
  )).orderBy(asc(s.osTeams.id)).limit(51);
  return { mine, items: items.slice(0, 50), nextCursor: items.length > 50 ? items[49].id : null };
}

/** Fixed HTD 2027 rule: at most 40 teams. */
export const TEAM_LIMIT = 40;

export async function createTeam(tx: Tx, actor: Actor, eventId: string, data: z.infer<typeof teamInput>) {
  const scope = await eventScope(tx, eventId);
  const cfg = await settings(tx, eventId);
  await participant(tx, eventId, actor.id);
  if (await myTeam(tx, eventId, actor.id)) throw conflict('already_on_team', 'Та багт бүртгэлтэй байна.', 'You already belong to a team.');
  if(eventId===DARKHAN && !display.safeParse(data.name).success)throw forbidden();
  if (eventId === DARKHAN) {
    const [formed] = await tx.select({ n: count() }).from(s.osTeams)
      .where(and(eq(s.osTeams.eventId, eventId), isNotNull(s.osTeams.captainId)));
    if (formed.n >= Math.min(cfg.teamLimit ?? TEAM_LIMIT, TEAM_LIMIT)) {
      throw conflict('team_limit', '40 багийн хязгаарт хүрсэн. Нээлттэй багт нэгдэх хүсэлт илгээнэ үү.', 'The 40-team limit is reached. Ask to join an open team.');
    }
  }
  const [team] = await tx.insert(s.osTeams).values({ ...data, eventId, captainId: actor.id }).onConflictDoNothing().returning();
  if (!team) throw conflict('team_name', 'Багийн нэр ашиглагдаж байна.', 'That team name is already in use.');
  await tx.delete(s.osRequests).where(and(eq(s.osRequests.eventId,eventId),eq(s.osRequests.userId,actor.id)));
  await tx.insert(s.osTeamMembers).values({ eventId, teamId: team.id, userId: actor.id });
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'team_created', subject: team.id });
  if(eventId===DARKHAN)await balance(tx);
  return team;
}

export async function invite(tx: Tx, actor: Actor, eventId: string, data: z.infer<typeof invitationInput>) {
  const scope = await eventScope(tx, eventId);
  const cfg = await settings(tx, eventId);
  await participant(tx, eventId, actor.id);
  if ((await myTeam(tx, eventId, actor.id))?.id !== data.teamId) throw forbidden();
  const [team] = await tx.select().from(s.osTeams).where(and(eq(s.osTeams.eventId, eventId), eq(s.osTeams.id, data.teamId)));
  if (team?.captainId !== actor.id) throw forbidden();
  await participant(tx, eventId, data.userId);
  if (await myTeam(tx, eventId, data.userId)) throw conflict('already_on_team', 'Хэрэглэгч багт бүртгэлтэй.', 'The invitee already belongs to a team.');
  const key = and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.teamId, data.teamId));
  if ((await tx.select({ n: count() }).from(s.osTeamMembers).where(key))[0].n >= cfg.maxTeamSize) {
    throw conflict('team_full', 'Баг дүүрсэн байна.', 'The team is full.');
  }
  const [old] = await tx.select().from(s.osTeamInvites).where(and(eq(s.osTeamInvites.eventId, eventId),
    eq(s.osTeamInvites.teamId, data.teamId), eq(s.osTeamInvites.userId, data.userId)));
  if (old?.state === 'pending' && old.expiresAt > new Date()) return old;
  if(eventId===DARKHAN){
    const [request]=await tx.delete(s.osRequests).where(and(eq(s.osRequests.eventId,eventId),eq(s.osRequests.teamId,data.teamId),eq(s.osRequests.userId,data.userId))).returning();
    if(!request)throw forbidden();
  }
  const expiresAt = new Date(Date.now() + 7 * 86400_000);
  const [row] = await tx.insert(s.osTeamInvites).values({ ...data, eventId, expiresAt }).onConflictDoUpdate({
    target: [s.osTeamInvites.eventId, s.osTeamInvites.teamId, s.osTeamInvites.userId], set: { expiresAt, state: 'pending' },
  }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'team_invited', subject: row.id });
  await enqueueNotice(tx, data.userId, 'team_invitation', l('Эвентийн багаас урилга ирсэн.', 'You received an event team invitation.'));
  return row;
}

export async function incomingInvites(tx: Tx, actor: Actor, eventId: string) {
  await eventScope(tx, eventId);
  await participant(tx, eventId, actor.id);
  return tx.select({ id: s.osTeamInvites.id, teamId: s.osTeamInvites.teamId, name: s.osTeams.name, expiresAt: s.osTeamInvites.expiresAt })
    .from(s.osTeamInvites).innerJoin(s.osTeams, eq(s.osTeams.id, s.osTeamInvites.teamId))
    .where(and(eq(s.osTeamInvites.eventId, eventId), eq(s.osTeamInvites.userId, actor.id),
      eq(s.osTeamInvites.state, 'pending'), gt(s.osTeamInvites.expiresAt, new Date()), isNotNull(s.osTeams.captainId)))
    .orderBy(desc(s.osTeamInvites.createdAt)).limit(50);
}

export async function answerInvite(tx: Tx, actor: Actor, eventId: string, data: z.infer<typeof invitationResponse>) {
  const scope = await eventScope(tx, eventId);
  const cfg = await settings(tx, eventId);
  await participant(tx, eventId, actor.id);
  const key = and(eq(s.osTeamInvites.id, data.invitationId), eq(s.osTeamInvites.eventId, eventId), eq(s.osTeamInvites.userId, actor.id));
  const [row] = await tx.select().from(s.osTeamInvites).where(key);
  if (!row) throw notFound();
  const state = data.accept ? 'accepted' : 'declined';
  if (row.state === state) return { state };
  if (row.state !== 'pending' || row.expiresAt <= new Date()) throw conflict('invite_closed', 'Урилга хаагдсан байна.', 'The invitation is closed.');
  if (data.accept) {
    const [team] = await tx.select().from(s.osTeams).where(and(eq(s.osTeams.eventId, eventId), eq(s.osTeams.id, row.teamId)));
    if (!team?.captainId) throw notFound();
    if (await myTeam(tx, eventId, actor.id)) throw conflict('already_on_team', 'Та багт бүртгэлтэй байна.', 'You already belong to a team.');
    const [used] = await tx.select({ n: count() }).from(s.osTeamMembers)
      .where(and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.teamId, row.teamId)));
    if (used.n >= cfg.maxTeamSize) throw conflict('team_full', 'Баг дүүрсэн байна.', 'The team is full.');
    await tx.delete(s.osRequests).where(and(eq(s.osRequests.eventId,eventId),eq(s.osRequests.userId,actor.id)));
    await tx.insert(s.osTeamMembers).values({ eventId, teamId: row.teamId, userId: actor.id });
  }
  await tx.update(s.osTeamInvites).set({ state }).where(key);
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'team_invite_' + state, subject: row.id });
  return { state };
}

async function ownProject(tx: Tx, actor: Actor, eventId: string) {
  await participant(tx, eventId, actor.id);
  const team = await myTeam(tx, eventId, actor.id);
  if (!team) throw notFound();
  return { team, current: await project(tx, eventId, team.id) };
}

export async function readProject(tx: Tx, actor: Actor, eventId: string) {
  await eventScope(tx, eventId);
  return (await ownProject(tx, actor, eventId)).current;
}

export async function saveProject(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof projectUpdate>) {
  const scope = await eventScope(tx, eventId);
  const cfg = await settings(tx, eventId);
  const { team, current } = await ownProject(tx, actor, eventId);
  if (eventId === DARKHAN) {
    if (cfg.lifecycle !== 'EVENT_LIVE' || !cfg.submissionsApproved || cfg.submissionsLocked ||
        (cfg.submissionDeadline && cfg.submissionDeadline <= new Date())) throw forbidden();
    if (current?.booth) {
      const [assigned] = await tx.select({ id: s.osAssignments.id }).from(s.osAssignments)
        .where(eq(s.osAssignments.projectId, current.id)).limit(1);
      if (assigned) throw conflict('pinned', 'Шүүгч томилсон тул төслийг өөрчлөх боломжгүй.', 'Project assigned for judging.');
    }
  }
  if(eventId===DARKHAN && (!display.safeParse(input.title).success || /@|(?:\d[ -]*){8}/.test(input.summary)))throw forbidden();
  if (eventId === DARKHAN) projectGuard(current, input);
  const { expectedRevision, ...draft } = input;
  if ((current?.revision ?? 0) !== expectedRevision) throw conflict('stale_revision', 'Төслийг дахин ачаална уу.', 'Reload the project.');
  const values = { ...draft, revision: expectedRevision + 1, updatedAt: new Date() };
  const [next] = await tx.insert(s.osProjects).values({ ...values, eventId, teamId: team.id })
    .onConflictDoUpdate({ target: [s.osProjects.eventId, s.osProjects.teamId], set: values }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'project_saved', subject: next.id });
  return next;
}

export async function submissionSettings(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof submissionSettingsInput>) {
  const scope = await eventScope(tx, eventId);
  requirePermission(actor, 'event.manage', scope);
  await settings(tx, eventId);
  await tx.update(s.eventSettings).set({
    submissionsApproved: input.enabled, submissionsLocked: input.locked,
    submissionDeadline: input.deadline ? new Date(input.deadline) : null,
  }).where(eq(s.eventSettings.eventId, eventId));
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'submission_controls_changed', subject: eventId });
  return input;
}

export async function submitProject(tx: Tx, actor: Actor, eventId: string, revision: number) {
  const scope = await eventScope(tx, eventId);
  const cfg = await settings(tx, eventId);
  const { current } = await ownProject(tx, actor, eventId);
  if (!current) throw notFound();
  const [old] = await tx.select().from(s.osSubmissions).where(and(eq(s.osSubmissions.projectId, current.id), eq(s.osSubmissions.revision, revision)));
  if (old) return old;
  if (current.revision !== revision) throw conflict('stale_revision', 'Төслийг дахин ачаална уу.', 'Reload the project.');
  if ((eventId===DARKHAN && cfg.lifecycle!=='EVENT_LIVE') || !cfg.submissionsApproved || cfg.submissionsLocked || (cfg.submissionDeadline && cfg.submissionDeadline <= new Date())) {
    throw conflict('submissions_closed', 'Төсөл хүлээн авах хугацаа дууссан.', 'Submissions are closed.');
  }
  if (eventId === DARKHAN && !current.category) {
    throw bad(l('Төслийн чиглэлээ сонгоно уу.', 'Choose the project category.'), 'category_required');
  }
  if (eventId === DARKHAN && missingDetails(current.details).length) {
    throw bad(l('Илгээхийн өмнө албан ёсны бүх талбарыг бөглөж, код эсвэл зураг/тэмдэглэлийн холбоос оруулна уу.', 'Fill in every official field and add a code or photo/notes link before submitting.'), 'details_required');
  }
  if(eventId===DARKHAN && current.booth){
    const [pinned]=await tx.select({id:s.osAssignments.id}).from(s.osAssignments).where(eq(s.osAssignments.projectId,current.id)).limit(1);
    if(pinned)throw conflict('pinned','Шүүгч томилсон тул төслийг өөрчлөх боломжгүй.','Project assigned for judging.');
  }
  if(!current.booth){
    const booth=cfg.lastBooth+1;
    await tx.update(s.eventSettings).set({lastBooth:booth}).where(eq(s.eventSettings.eventId,eventId));
    await tx.update(s.osProjects).set({booth}).where(eq(s.osProjects.id,current.id));
  }
  const [row] = await tx.insert(s.osSubmissions).values({
    projectId: current.id, revision, snapshot: { title: current.title, summary: current.summary, ...(current.category ? { category: current.category } : {}), ...(current.details ? { details: current.details } : {}) }, submittedBy: actor.id,
  }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'project_submitted', subject: row.id });
  return row;
}

export async function submissions(tx: Tx, actor: Actor, eventId: string) {
  await eventScope(tx, eventId);
  const { current } = await ownProject(tx, actor, eventId);
  if (!current) throw notFound();
  return tx.select().from(s.osSubmissions).where(eq(s.osSubmissions.projectId, current.id)).orderBy(desc(s.osSubmissions.revision)).limit(50);
}

export async function tasks(tx: Tx, actor: Actor, eventId: string) {
  await eventScope(tx, eventId);
  const { current } = await ownProject(tx, actor, eventId);
  if (!current) throw notFound();
  return tx.select().from(s.osTasks).where(eq(s.osTasks.projectId, current.id)).orderBy(asc(s.osTasks.id)).limit(100);
}

export async function saveTask(tx: Tx, actor: Actor, eventId: string, { taskId, ...input }: z.infer<typeof taskInput>) {
  const scope = await eventScope(tx, eventId);
  await settings(tx, eventId);
  const { current } = await ownProject(tx, actor, eventId);
  if (!current) throw notFound();
  const values = { ...input, updatedAt: new Date() };
  const projectKey = eq(s.osTasks.projectId, current.id);
  if (!taskId && (await tx.select({ n: count() }).from(s.osTasks).where(projectKey))[0].n >= 100) {
    throw conflict('task_limit', 'Ажлын тооны хязгаарт хүрсэн.', 'The project task limit is reached.');
  }
  const [row] = taskId ? await tx.update(s.osTasks).set(values)
    .where(and(eq(s.osTasks.id, taskId), projectKey)).returning()
    : await tx.insert(s.osTasks).values({ ...values, projectId: current.id }).returning();
  if (!row) throw notFound();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'project_task_saved', subject: row.id });
  return row;
}
