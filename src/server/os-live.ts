import { DARKHAN } from '@/lib/darkhan';
import { approvedEvent } from './os-enrollment';
import { and, count, eq, isNotNull } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { eventPhaseInput } from '@/lib/os-contract';
import { newTicketToken, newToken } from './auth/password';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { forbidden, notFound, HttpError } from './http';
import { resolveScope, requirePermission, type Actor } from './os-access';

const invalidPhase = () => new HttpError(409, l('Эвентийн үе шат тохирохгүй байна.', 'The event phase does not allow this operation.'), 'event_phase');
const phaseAfter: Partial<Record<typeof s.eventSettings.$inferSelect.lifecycle, typeof s.eventSettings.$inferSelect.lifecycle>> = {
  CONCEPT: 'INTERNAL_TESTING', INTERNAL_TESTING: 'REGISTRATION_OPEN', REGISTRATION_OPEN: 'REGISTRATION_CLOSED',
  REGISTRATION_CLOSED: 'EVENT_LIVE', EVENT_LIVE: 'EVENT_COMPLETED',
};

async function eventScope(tx: Tx, id: string) {
  if (id === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id });
}

async function checkPhase(tx: Tx, id: string) {
  const [row] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id)).for('update');
  if (!row) throw notFound();
  return row;
}

export async function setEventPhase(tx: Tx, actor: Actor, id: string, input: z.infer<typeof eventPhaseInput>) {
  const context = await eventScope(tx, id);
  requirePermission(actor, 'live.manage', context);
  const row = await checkPhase(tx, id);
  if (input.phase !== row.lifecycle && phaseAfter[row.lifecycle] !== input.phase) throw invalidPhase();
  if (input.phase === 'REGISTRATION_OPEN' && row.lifecycle !== 'REGISTRATION_OPEN' && !actor.founder) throw forbidden();
  const countdownTo = input.countdownTo ? new Date(input.countdownTo) : null;
  await tx.update(s.eventSettings).set({ lifecycle: input.phase, countdownTo,
    ...(row.lifecycle === 'EVENT_LIVE' && input.phase === 'EVENT_COMPLETED' ? { eventEndsAt: new Date() } : {}),
  }).where(eq(s.eventSettings.eventId, id));
  if (row.lifecycle === 'EVENT_LIVE' && input.phase === 'EVENT_COMPLETED') {
    await tx.update(s.osStageItems).set({ state: 'complete', updatedAt: new Date() })
      .where(and(eq(s.osStageItems.eventId, id), eq(s.osStageItems.state, 'live')));
  }
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: 'event_phase_updated', subject: input.phase });
  return { phase: input.phase, countdownTo };
}

export async function liveEvent(id: string) {
  const db = await getDb();
  const [row] = await db.select({ title: s.events.name, phase: s.eventSettings.lifecycle, countdownTo: s.eventSettings.countdownTo })
    .from(s.events).innerJoin(s.eventSettings, eq(s.eventSettings.eventId, s.events.id))
    .where(eq(s.events.id, id));
  if (!row || id === EVENT_ID || !['EVENT_LIVE', 'EVENT_COMPLETED'].includes(row.phase)) throw notFound();
  return { ...row, serverNow: new Date().toISOString() };
}

export async function liveOperationCounts(tx: Tx, actor: Actor, id: string) {
  const context = await eventScope(tx, id);
  requirePermission(actor, 'live.manage', context);
  const [checkedIn, checkedOut, submissions, scores] = await Promise.all([
    tx.select({ n: count() }).from(s.osTickets).where(and(eq(s.osTickets.eventId, id), isNotNull(s.osTickets.checkedInAt))),
    tx.select({ n: count() }).from(s.osTickets).where(and(eq(s.osTickets.eventId, id), isNotNull(s.osTickets.checkedOutAt))),
    tx.selectDistinct({ projectId: s.osSubmissions.projectId }).from(s.osSubmissions)
      .innerJoin(s.osProjects, eq(s.osProjects.id, s.osSubmissions.projectId)).where(eq(s.osProjects.eventId, id)),
    tx.select({ n: count() }).from(s.osAssignments).innerJoin(s.osRounds, eq(s.osRounds.id, s.osAssignments.roundId))
      .where(and(eq(s.osRounds.eventId, id), isNotNull(s.osAssignments.lockedAt))),
  ]);
  return { checkedIn: checkedIn[0].n, checkedOut: checkedOut[0].n, onSite: checkedIn[0].n - checkedOut[0].n, submittedProjects: submissions.length, finalEvaluations: scores[0].n };
}

const appKey = (eventId: string, userId: string) => and(eq(s.osApplications.eventId, eventId), eq(s.osApplications.userId, userId));
const ticketKey = (eventId: string, userId: string) => and(eq(s.osTickets.eventId, eventId), eq(s.osTickets.userId, userId));

export async function myTicket(tx: Tx, actor: Actor, id: string, create: boolean) {
  await eventScope(tx, id);
  if (create) await checkPhase(tx, id);
  const [application] = await tx.select({ status: s.osApplications.status, verified:s.osApplications.verifiedAt,version:s.osApplications.policyVersion }).from(s.osApplications).where(appKey(id, actor.id));
  if (application?.status !== 'accepted' || (id===DARKHAN && (!application.verified || !await approvedEvent(tx,application.version)))) throw forbidden();
  if (create) await tx.insert(s.osTickets).values({ eventId: id, userId: actor.id, token: newTicketToken() })
    .onConflictDoNothing({ target: [s.osTickets.eventId, s.osTickets.userId] });
  return (await tx.select({ token: s.osTickets.token, checkedInAt: s.osTickets.checkedInAt, checkedOutAt: s.osTickets.checkedOutAt })
    .from(s.osTickets).where(ticketKey(id, actor.id)))[0] ?? null;
}

export async function scanTicket(tx: Tx, actor: Actor, id: string, token: string, direction: 'in' | 'out' = 'in') {
  const context = await eventScope(tx, id);
  requirePermission(actor, 'checkin.scan', context);
  if ((await checkPhase(tx, id)).lifecycle !== 'EVENT_LIVE') throw invalidPhase();
  const [ticket] = await tx.select({ verified:s.osApplications.verifiedAt,version:s.osApplications.policyVersion,userId: s.osTickets.userId,
    checkedInAt: s.osTickets.checkedInAt, checkedOutAt: s.osTickets.checkedOutAt }).from(s.osTickets)
    .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, s.osTickets.eventId), eq(s.osApplications.userId, s.osTickets.userId)))
    .where(and(eq(s.osTickets.eventId, id), eq(s.osTickets.token, token), eq(s.osApplications.status, 'accepted')));
  if (!ticket || (id===DARKHAN && (!ticket.verified || !await approvedEvent(tx,ticket.version)))) throw notFound();
  // Repeat scans are idempotent: the same direction twice changes nothing and is not audited again.
  if (direction === 'out') {
    if (!ticket.checkedInAt) throw new HttpError(409, l('Ирц бүртгэгдээгүй тасалбар.', 'This ticket has not been checked in.'), 'not_checked_in');
    if (ticket.checkedOutAt) return { checkedInAt: ticket.checkedInAt, checkedOutAt: ticket.checkedOutAt, changed: false, direction };
    const checkedOutAt = new Date();
    await tx.update(s.osTickets).set({ checkedOutAt, checkedOutBy: actor.id }).where(ticketKey(id, ticket.userId));
    await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: 'ticket_checked_out', subject: ticket.userId });
    return { checkedInAt: ticket.checkedInAt, checkedOutAt, changed: true, direction };
  }
  if (ticket.checkedInAt && !ticket.checkedOutAt) return { checkedInAt: ticket.checkedInAt, checkedOutAt: null, changed: false, direction };
  const checkedInAt = ticket.checkedInAt ?? new Date();
  await tx.update(s.osTickets).set({ checkedInAt, checkedInBy: actor.id, checkedOutAt: null, checkedOutBy: null }).where(ticketKey(id, ticket.userId));
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: ticket.checkedOutAt ? 'ticket_reentered' : 'ticket_checked_in', subject: ticket.userId });
  return { checkedInAt, checkedOutAt: null, changed: true, direction };
}

export async function myCertificate(tx: Tx, actor: Actor, id: string) {
  await eventScope(tx, id);
  return (await tx.select().from(s.osCertificates)
    .where(and(eq(s.osCertificates.eventId, id), eq(s.osCertificates.userId, actor.id))))[0] ?? null;
}

export async function issueCertificate(tx: Tx, actor: Actor, id: string, userId: string, revoke: boolean) {
  const context = await eventScope(tx, id);
  requirePermission(actor, 'live.manage', context);
  if ((await checkPhase(tx, id)).lifecycle !== 'EVENT_COMPLETED') throw invalidPhase();
  const key = and(eq(s.osCertificates.eventId, id), eq(s.osCertificates.userId, userId));
  const [previous] = await tx.select().from(s.osCertificates).where(key);
  if (previous && (!revoke || previous.revokedAt)) return previous;
  if (revoke && !previous) throw notFound();
  let row: typeof s.osCertificates.$inferSelect;
  if (revoke) {
    [row] = await tx.update(s.osCertificates).set({ revokedAt: new Date() }).where(key).returning();
  } else {
    const [ticket] = await tx.select({ checked: s.osTickets.checkedInAt }).from(s.osTickets)
      .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, s.osTickets.eventId), eq(s.osApplications.userId, s.osTickets.userId)))
      .where(and(ticketKey(id, userId), eq(s.osApplications.status, 'accepted')));
    if (!ticket?.checked) throw forbidden();
    [row] = await tx.insert(s.osCertificates).values({ eventId: id, userId, code: newToken(18) }).returning();
  }
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: revoke ? 'certificate_revoked' : 'certificate_issued', subject: userId });
  return row;
}

export async function verifyCertificate(id: string, code: string) {
  const db = await getDb();
  const [row] = await db.select({ event: s.events.name, issuedAt: s.osCertificates.issuedAt, revokedAt: s.osCertificates.revokedAt })
    .from(s.osCertificates).innerJoin(s.events, eq(s.osCertificates.eventId, s.events.id))
    .where(and(eq(s.osCertificates.eventId, id), eq(s.osCertificates.code, code)));
  if (!row || row.revokedAt) throw notFound();
  return { valid: true, event: row.event, issuedAt: row.issuedAt };
}
