import { and, asc, count, eq, gt } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { applicationInput, formInput, reviewInput } from '@/lib/os-contract';
import { enrollmentEnabled } from './access-policy';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { can, requirePermission, resolveScope, type Actor } from './os-access';

const conflict = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const closed = () => conflict('enrollment_closed', 'Элсэлт хаалттай байна.', 'Enrollment is closed.');

async function eventForEnrollment(tx: Tx, id: string) {
  // The legacy event already has a guardian-consent workflow and a single capacity ledger.
  if (id === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id });
}

async function lockedSettings(tx: Tx, id: string) {
  const [settings] = await tx.select({ capacity: s.eventSettings.capacity, phase: s.eventSettings.lifecycle })
    .from(s.eventSettings).where(eq(s.eventSettings.eventId, id)).for('update');
  if (!settings) throw notFound();
  return settings;
}

async function form(tx: Tx, id: string) {
  const [row] = await tx.select().from(s.osForms).where(eq(s.osForms.eventId, id));
  return row;
}

export async function publicForm(id: string) {
  if (!enrollmentEnabled()) throw notFound();
  const db = await getDb();
  return db.transaction(async tx => {
    await eventForEnrollment(tx, id);
    const [settings] = await tx.select({ phase: s.eventSettings.lifecycle }).from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
    const row = await form(tx, id);
    if (!row?.open || settings?.phase !== 'REGISTRATION_OPEN') throw notFound();
    return row;
  });
}

export async function updateForm(tx: Tx, actor: Actor, id: string, input: z.infer<typeof formInput>) {
  const scope = await eventForEnrollment(tx, id);
  requirePermission(actor, 'enrollment.manage', scope);
  if (input.open && !actor.founder) throw forbidden();
  await lockedSettings(tx, id);
  const previous = await form(tx, id);
  if ((previous?.revision ?? 0) !== input.expectedRevision) {
    throw conflict('stale_revision', 'Маягтын хувилбар өөрчлөгдсөн.', 'The form revision changed.');
  }
  const { expectedRevision, ...data } = input;
  const record = { ...data, revision: expectedRevision + 1, eventId: id };
  const [next] = await tx.insert(s.osForms).values(record).onConflictDoUpdate({ target: s.osForms.eventId, set: record }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: next.open ? 'form_opened' : 'form_saved', subject: String(next.revision) });
  return next;
}

export async function readForm(tx: Tx, actor: Actor, id: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  return (await form(tx, id)) ?? null;
}

export async function ownApplication(tx: Tx, actor: Actor, id: string) {
  const scope = await eventForEnrollment(tx, id);
  const [application] = await tx.select().from(s.osApplications)
    .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, actor.id)));
  if (application) return application;
  if (!can(actor, 'event.read', scope) && !(await form(tx, id))?.open) throw notFound();
  return null;
}

export async function submitApplication(tx: Tx, actor: Actor, id: string, input: z.infer<typeof applicationInput>) {
  const scope = await eventForEnrollment(tx, id);
  if (!enrollmentEnabled()) throw closed();
  const settings = await lockedSettings(tx, id);
  const current = await form(tx, id);
  if (!current?.open || settings.phase !== 'REGISTRATION_OPEN') throw closed();
  if (current.revision !== input.revision) throw conflict('stale_revision', 'Маягтыг дахин ачаална уу.', 'Reload the enrollment form.');
  const questions = new Map(current.questions.map(q => [q.id, q]));
  for (const [key, answer] of Object.entries(input.answers)) {
    const q = questions.get(key);
    if (!q || (q.options && answer && !q.options.includes(answer))) {
      throw bad(l('Асуултын хариултаа шалгана уу.', 'Check the question responses.'), 'invalid_answers');
    }
  }
  if (current.questions.some(q => q.required && !input.answers[q.id])) {
    throw bad(l('Заавал хариулах асуулт үлдсэн байна.', 'Required responses are missing.'), 'invalid_answers');
  }
  const existing = await ownApplication(tx, actor, id);
  if (existing) {
    if (existing.revision === input.revision && Object.keys(existing.answers).length === Object.keys(input.answers).length
      && Object.entries(input.answers).every(([key, value]) => existing.answers[key] === value)) return existing;
    throw conflict('already_applied', 'Хүсэлт өмнө нь бүртгэгдсэн.', 'An application already exists.');
  }
  const [row] = await tx.insert(s.osApplications).values({
    eventId: id, userId: actor.id, revision: current.revision, answers: input.answers,
    questions: current.questions, policyVersion: current.policyVersion, acceptedPolicy: current.policy,
  }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'application_submitted', subject: actor.id });
  return row;
}

export async function listApplications(tx: Tx, actor: Actor, id: string, cursor?: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  return tx.select({
    id: s.osApplications.userId, status: s.osApplications.status, revision: s.osApplications.revision,
    createdAt: s.osApplications.createdAt, updatedAt: s.osApplications.updatedAt,
  }).from(s.osApplications).where(and(eq(s.osApplications.eventId, id), cursor ? gt(s.osApplications.userId, cursor) : undefined))
    .orderBy(asc(s.osApplications.userId)).limit(51);
}

export async function reviewApplication(tx: Tx, actor: Actor, id: string, input: z.infer<typeof reviewInput>) {
  const scope = await eventForEnrollment(tx, id);
  requirePermission(actor, 'enrollment.manage', scope);
  if (input.userId === actor.id) throw forbidden();
  const settings = await lockedSettings(tx, id);
  const key = and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, input.userId));
  const [before] = await tx.select().from(s.osApplications).where(key);
  if (!before) throw notFound();
  if (before.status === input.status) return before;
  if (before.status === 'withdrawn') throw conflict('withdrawn', 'Хүсэлт цуцлагдсан.', 'The application was withdrawn.');
  if (input.status === 'accepted') {
    if (!enrollmentEnabled() || !['REGISTRATION_OPEN', 'REGISTRATION_CLOSED'].includes(settings.phase)) throw closed();
    const [used] = await tx.select({ n: count() }).from(s.osApplications)
      .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.status, 'accepted')));
    if (used.n >= settings.capacity) throw conflict('capacity_full', 'Эвентийн суудал дүүрсэн.', 'Event capacity is full.');
  }
  const [row] = await tx.update(s.osApplications).set({ status: input.status, updatedAt: new Date() }).where(key).returning();
  if (before.status === 'accepted' && input.status !== 'accepted') {
    // Membership must not outlive enrollment, including a captain's recruiting permissions.
    const [membership] = await tx.delete(s.osTeamMembers).where(and(
      eq(s.osTeamMembers.eventId, id), eq(s.osTeamMembers.userId, input.userId),
    )).returning({ teamId: s.osTeamMembers.teamId });
    if (membership) {
      const [replacement] = await tx.select({ id: s.osTeamMembers.userId }).from(s.osTeamMembers)
        .where(and(eq(s.osTeamMembers.eventId, id), eq(s.osTeamMembers.teamId, membership.teamId)))
        .orderBy(asc(s.osTeamMembers.createdAt), asc(s.osTeamMembers.userId)).limit(1);
      await tx.update(s.osTeams).set(replacement ? { captainId: replacement.id } : { captainId: null, recruiting: false })
        .where(and(eq(s.osTeams.eventId, id), eq(s.osTeams.id, membership.teamId), eq(s.osTeams.captainId, input.userId)));
    }
  }
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'application_' + input.status, subject: input.userId });
  return row;
}

export async function applicationForReview(tx: Tx, actor: Actor, id: string, userId: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  const [row] = await tx.select().from(s.osApplications)
    .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, userId)));
  if (!row) throw notFound();
  return row;
}
