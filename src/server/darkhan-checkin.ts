// Check-in desk for the `checkin` space (package `access`). `scanTicket` in os-live keeps the semantics
// (in / out / re-entry, idempotent repeats, audit). This module only classifies the outcome for the phone UI
// and reads the operator's board: totals plus the operator's own recent scans, names only, never contacts.
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { DARKHAN } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import { HttpError } from './http';
import { requirePermission, resolveScope, type Actor } from './os-access';
import { approvedEvent } from './os-enrollment';
import { scanTicket } from './os-live';

export const ticketCode = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^HTD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/));
export const checkinScanInput = z.object({ token: ticketCode, direction: z.enum(['in', 'out']) }).strict();

export type ScanState =
  | 'checked_in'
  | 'already_in'
  | 're_entry'
  | 'checked_out'
  | 'already_out'
  | 'not_checked_in'
  | 'invalid'
  | 'not_accepted';
export type ScanResult = { state: ScanState; direction: 'in' | 'out'; name: string | null; minor: boolean; at: string | null };

const SCAN_ACTIONS = ['ticket_checked_in', 'ticket_checked_out', 'ticket_reentered'] as const;
const nameOf = sql<string | null>`coalesce(${s.osBadges.printName}, ${s.osApplications.answers}->>'name')`;

async function desk(tx: Tx, actor: Actor) {
  const scope = await resolveScope(tx, { kind: 'event', id: DARKHAN });
  requirePermission(actor, 'checkin.scan', scope);
  return scope;
}

export async function checkinScan(tx: Tx, actor: Actor, token: string, direction: 'in' | 'out'): Promise<ScanResult> {
  await desk(tx, actor);
  const [ticket] = await tx
    .select({
      status: s.osApplications.status,
      verified: s.osApplications.verifiedAt,
      version: s.osApplications.policyVersion,
      adult: s.osApplications.adult,
      checkedOutAt: s.osTickets.checkedOutAt,
      name: nameOf,
    })
    .from(s.osTickets)
    .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, s.osTickets.eventId), eq(s.osApplications.userId, s.osTickets.userId)))
    .leftJoin(s.osBadges, and(eq(s.osBadges.eventId, s.osTickets.eventId), eq(s.osBadges.userId, s.osTickets.userId)))
    .where(and(eq(s.osTickets.eventId, DARKHAN), eq(s.osTickets.token, token)));
  const base = { direction, name: ticket?.name ?? null, minor: ticket ? ticket.adult !== true : false, at: null };
  if (!ticket) return { ...base, state: 'invalid' };
  if (ticket.status !== 'accepted' || !ticket.verified || !(await approvedEvent(tx, ticket.version)))
    return { ...base, state: 'not_accepted' };
  let result: Awaited<ReturnType<typeof scanTicket>>;
  try {
    result = await scanTicket(tx, actor, DARKHAN, token, direction);
  } catch (error) {
    if (error instanceof HttpError && error.code === 'not_checked_in') return { ...base, state: 'not_checked_in' };
    if (error instanceof HttpError && error.status === 404) return { ...base, state: 'not_accepted' };
    throw error;
  }
  if (direction === 'out')
    return { ...base, state: result.changed ? 'checked_out' : 'already_out', at: result.checkedOutAt?.toISOString() ?? null };
  return {
    ...base,
    state: !result.changed ? 'already_in' : ticket.checkedOutAt ? 're_entry' : 'checked_in',
    at: result.checkedInAt.toISOString(),
  };
}

/** Totals for the whole event plus this operator's last scans (names only). */
export async function checkinBoard(tx: Tx, actor: Actor) {
  await desk(tx, actor);
  const [cfg] = await tx.select({ phase: s.eventSettings.lifecycle }).from(s.eventSettings).where(eq(s.eventSettings.eventId, DARKHAN));
  const ticketKey = eq(s.osTickets.eventId, DARKHAN);
  // One transaction client: run the counts one after another.
  const [tickets] = await tx.select({ n: count() }).from(s.osTickets).where(ticketKey);
  const [onSite] = await tx.select({ n: count() }).from(s.osTickets)
    .where(and(ticketKey, isNotNull(s.osTickets.checkedInAt), isNull(s.osTickets.checkedOutAt)));
  const [left] = await tx.select({ n: count() }).from(s.osTickets).where(and(ticketKey, isNotNull(s.osTickets.checkedOutAt)));
  const recent = await tx
    .select({ action: s.osAudit.action, at: s.osAudit.createdAt, name: nameOf })
    .from(s.osAudit)
    .leftJoin(s.osApplications, and(eq(s.osApplications.eventId, DARKHAN), eq(s.osApplications.userId, s.osAudit.subject)))
    .leftJoin(s.osBadges, and(eq(s.osBadges.eventId, DARKHAN), eq(s.osBadges.userId, s.osAudit.subject)))
    .where(and(eq(s.osAudit.eventId, DARKHAN), eq(s.osAudit.actorId, actor.id), inArray(s.osAudit.action, [...SCAN_ACTIONS])))
    .orderBy(desc(s.osAudit.createdAt))
    .limit(12);
  return {
    live: cfg?.phase === 'EVENT_LIVE',
    tickets: tickets.n,
    onSite: onSite.n,
    checkedOut: left.n,
    notArrived: tickets.n - onSite.n - left.n,
    recent: recent.map((r) => ({
      at: r.at.toISOString(),
      name: r.name ?? '—',
      kind: r.action === 'ticket_checked_out' ? ('out' as const) : r.action === 'ticket_reentered' ? ('re_entry' as const) : ('in' as const),
    })),
  };
}
export type CheckinBoard = Awaited<ReturnType<typeof checkinBoard>>;
