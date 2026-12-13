import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { DARKHAN as id, skills } from '@/lib/darkhan';
import { getDb, schema as s } from './db/client';
import { aiConfigured, reserveAi, structuredCall } from './ai';
import { balance } from './darkhan-mentors';

// Only the six public vocabulary terms leave the server. No applicant, mentor or team records.
const result = z.object({ related: z.array(z.number().int()) }).strict();
export function validOrder(order: number[]) {
  return (
    order.length === skills.length &&
    order.every((v, i) => Number.isInteger(v) && v >= 0 && v < skills.length && v !== i)
  );
}
export async function rankSkills() {
  if (process.env.HTD_MENTOR_RANKING !== 'approved' || !aiConfigured()) return;
  const db = await getDb();
  const [cfg] = await db.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
  if (
    !cfg?.aiMatchingEnabled ||
    !cfg.matchingApproved ||
    cfg.skillOrder ||
    cfg.lifecycle !== 'EVENT_LIVE' ||
    !(await reserveAi('matching', { global: cfg.aiMatchingDailyLimit }))
  )
    return;
  const response = await structuredCall({
    bucket: 'matching',
    effort: 'low',
    maxTokens: 180,
    schema: result,
    system:
      'For each public hackathon skill in the list, choose the zero-based index of one other related skill helpful for coaching. Return one index per term in the original order. No self matches.',
    user: JSON.stringify(skills),
  });
  if (!response || !validOrder(response.data.related)) return;
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(s.eventSettings)
      .set({ skillOrder: response.data.related })
      .where(
        and(
          eq(s.eventSettings.eventId, id),
          eq(s.eventSettings.lifecycle, 'EVENT_LIVE'),
          eq(s.eventSettings.aiMatchingEnabled, true),
          eq(s.eventSettings.matchingApproved, true),
          isNull(s.eventSettings.skillOrder),
        ),
      )
      .returning();
    if (updated) await balance(tx);
  });
}
