// Shared building blocks for the action registry (actions.ts + actions-ops.ts). No actions live here.
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { L } from '@/lib/i18n/core';
import type { SessionUser } from './auth/session';
import { EVENT_ID, schema as s, type Tx } from './db/client';
import type { Role } from './db/schema';
import { HttpError } from './http';

export interface ActionResult {
  message: L | '';
  meta?: Record<string, unknown>;
  /** Runs after the transaction committed (e.g. sending email). Failures never undo the action. */
  after?: () => Promise<void>;
}
export interface Ctx {
  user: SessionUser;
  tx: Tx;
}
export interface ActionDef<T> {
  /** Roles allowed to call the action ('any' = every signed-in user). Admin always passes. */
  roles: Role[] | 'any';
  schema: z.ZodType<T>;
  run: (ctx: Ctx, input: T) => Promise<ActionResult>;
}
export const def = <T>(d: ActionDef<T>) => d;
export const conflict = (msg: L, code = 'conflict') => new HttpError(409, msg, code);

export async function settingsOf(tx: Tx) {
  const [row] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, EVENT_ID));
  return row;
}
export async function lockSettings(tx: Tx) {
  await tx.execute(sql`select event_id from event_settings where event_id = ${EVENT_ID} for update`);
  return settingsOf(tx);
}
export async function count(tx: Tx, q: ReturnType<typeof sql>) {
  const res = (await tx.execute(q)) as unknown as { rows: { n: number }[] };
  return Number(res.rows[0]?.n ?? 0);
}
export async function notify(tx: Tx, userId: string | null, kind: string, msg: L) {
  if (userId) await tx.insert(s.notifications).values({ userId, kind, messageMn: msg.mn, messageEn: msg.en });
}
export async function nameOf(tx: Tx, applicationId: string) {
  const [r] = await tx
    .select({ name: s.userProfiles.displayName, userId: s.applications.userId })
    .from(s.applications)
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.applications.userId))
    .where(eq(s.applications.id, applicationId));
  return { name: r?.name ?? '—', userId: r?.userId ?? null };
}
export async function activeTeam(tx: Tx, applicationId: string) {
  const [m] = await tx
    .select({ team: s.teams })
    .from(s.teamMemberships)
    .innerJoin(s.teams, eq(s.teams.id, s.teamMemberships.teamId))
    .where(and(eq(s.teamMemberships.applicationId, applicationId), isNull(s.teamMemberships.leftAt)));
  return m?.team ?? null;
}
export async function myApplication(tx: Tx, userId: string) {
  const [a] = await tx.select().from(s.applications).where(and(eq(s.applications.eventId, EVENT_ID), eq(s.applications.userId, userId)));
  return a && a.status !== 'withdrawn' ? a : null;
}
/** Duties narrow what crew may see; organizers and admins hold every duty implicitly. */
export async function dutiesOf(tx: Tx, user: SessionUser) {
  if (user.roles.includes('organizer') || user.roles.includes('admin')) return new Set(['checkin', 'food', 'merch', 'equipment', 'safety', 'mentor', 'stage', 'finance']);
  const rows = await tx.select({ duty: s.userDuties.duty }).from(s.userDuties).where(eq(s.userDuties.userId, user.id));
  return new Set<string>(rows.map((r) => r.duty));
}
