import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { stageInput } from '@/lib/os-contract';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { HttpError, notFound } from './http';
import { requirePermission, resolveScope, type Actor } from './os-access';

const items = s.osStageItems;

export async function readStage(eventId: string) {
  const db = await getDb();
  if (eventId === EVENT_ID) throw notFound();
  const [event] = await db.select({
    title: s.events.name, phase: s.eventSettings.lifecycle, countdownTo: s.eventSettings.countdownTo,
  }).from(s.events).innerJoin(s.eventSettings, eq(s.eventSettings.eventId, s.events.id))
    .where(eq(s.events.id, eventId));
  if (!event || !['EVENT_LIVE', 'EVENT_COMPLETED'].includes(event.phase)) throw notFound();
  const rows = await db.select({ id: items.id, title: items.title, detail: items.detail, kind: items.kind,
    state: items.state, startsAt: items.startsAt }).from(items).where(and(eq(items.eventId, eventId),
    inArray(items.state, ['scheduled', 'live', 'complete']))).orderBy(asc(items.startsAt), asc(items.id)).limit(100);
  return { ...event, items: rows, serverNow: new Date().toISOString() };
}

export async function updateStage(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof stageInput>) {
  if (eventId === EVENT_ID) throw notFound();
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  requirePermission(actor, 'live.manage', scope);
  const [event] = await tx.select({ phase: s.eventSettings.lifecycle }).from(s.eventSettings)
    .where(eq(s.eventSettings.eventId, eventId)).for('update');
  if (!event) throw notFound();
  if (input.state === 'live' && event.phase !== 'EVENT_LIVE') {
    throw new HttpError(409, l('Эвент шууд явагдаагүй байна.', 'The event is not live.'), 'event_phase');
  }
  const { id, startsAt, ...rest } = input;
  const now = new Date();
  const data = { ...rest, eventId, startsAt: startsAt ? new Date(startsAt) : null, updatedAt: now };
  if (id) {
    const [existing] = await tx.select({ id: items.id }).from(items).where(and(eq(items.eventId, eventId), eq(items.id, id)));
    if (!existing) throw notFound();
  }
  if (input.state === 'live') {
    await tx.update(items).set({ state: 'complete', updatedAt: now })
      .where(and(eq(items.eventId, eventId), eq(items.state, 'live'), id ? ne(items.id, id) : undefined));
  }
  const [saved] = id
    ? await tx.update(items).set(data).where(and(eq(items.eventId, eventId), eq(items.id, id))).returning()
    : await tx.insert(items).values(data).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'stage_item_saved', subject: saved.id });
  return saved;
}

export async function managedStage(tx: Tx, actor: Actor, eventId: string) {
  if (eventId === EVENT_ID) throw notFound();
  requirePermission(actor, 'live.manage', await resolveScope(tx, { kind: 'event', id: eventId }));
  return tx.select().from(items).where(eq(items.eventId, eventId)).orderBy(asc(items.startsAt), asc(items.id)).limit(100);
}
