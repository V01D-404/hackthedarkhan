import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { z } from 'zod';
import type { statusInput } from '@/lib/os-contract';
import { getDb, schema as s, type Tx } from './db/client';
import { notFound } from './http';
import { requirePermission, type Actor } from './os-access';

const platform = { organizationId: null, eventId: null };

export async function setIncident(tx: Tx, actor: Actor, input: z.infer<typeof statusInput>) {
  requirePermission(actor, 'role.manage', platform);
  const { id, publish, update, ...values } = input;
  const now = new Date();
  let incident;
  if (id) {
    const [original] = await tx.select().from(s.osStatusIncidents).where(eq(s.osStatusIncidents.id, id)).for('update');
    if (!original) throw notFound();
    [incident] = await tx.update(s.osStatusIncidents).set({
      ...values, updatedAt: now, publishedAt: publish ? original.publishedAt ?? now : null,
    }).where(eq(s.osStatusIncidents.id, id)).returning();
  } else {
    [incident] = await tx.insert(s.osStatusIncidents).values({ ...values, publishedAt: publish ? now : null }).returning();
  }
  await tx.insert(s.osStatusHistory).values({ incidentId: incident.id, state: values.state, update, published: publish });
  await tx.insert(s.osAudit).values({
    actorId: actor.id, action: publish ? 'status_publication_updated' : 'status_draft_updated', subject: incident.id,
  });
  return incident;
}

export async function statusOverview() {
  const db = await getDb();
  const incidents = await db.select().from(s.osStatusIncidents).where(isNotNull(s.osStatusIncidents.publishedAt))
    .orderBy(desc(s.osStatusIncidents.updatedAt), desc(s.osStatusIncidents.id)).limit(20);
  const h = s.osStatusHistory;
  const updates = incidents.length ? await db.select({
    incidentId: h.incidentId, state: h.state, update: h.update, createdAt: h.createdAt,
  }).from(h).where(and(inArray(h.incidentId, incidents.map(i => i.id)), eq(h.published, true)))
    .orderBy(desc(h.createdAt), desc(h.id)).limit(100) : [];
  return {
    database: 'operational' as const,
    incidents: incidents.map(incident => ({
      ...incident,
      updates: updates.filter(update => update.incidentId === incident.id).map(({ state, update, createdAt }) => ({ state, update, createdAt })),
    })),
    checkedAt: new Date().toISOString(),
  };
}
