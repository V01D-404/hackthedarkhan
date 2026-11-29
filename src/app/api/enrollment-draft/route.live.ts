import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { SKILLS } from '@/lib/demo/config';
import { l } from '@/lib/i18n/core';
import { enrollmentEnabled, hosted } from '@/server/access-policy';
import { requireUser } from '@/server/auth/session';
import { EVENT_ID, getDb, schema as s } from '@/server/db/client';
import { forbidden, handle, json, readJson } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

const shape = z.object({
  ageBand: z.enum(['', 'Junior', 'Youth', 'Open']),
  affiliation: z.enum(['', 'school', 'university', 'independent', 'province']),
  experience: z.enum(['', 'first', 'some', 'experienced']),
  category: z.enum(['', 'digital', 'engineering', 'open']),
  teamPreference: z.enum(['', 'find-team', 'have-team', 'solo']),
  skills: z.array(z.enum(SKILLS.map(({ id }) => id))).max(4),
  openToTeam: z.boolean(),
});

export const GET = handle(async () => {
  const user = await requireUser();
  if (!user.emailVerified || !enrollmentEnabled()) throw forbidden();
  const db = await getDb();
  const [item] = await db.select({ answers: s.enrollmentDrafts.answers }).from(s.enrollmentDrafts).where(eq(s.enrollmentDrafts.userId, user.id));
  return json({ draft: item?.answers ?? null });
});

export const PUT = handle(async (request: Request) => {
  const user = await requireUser();
  if (!user.emailVerified || !enrollmentEnabled()) throw forbidden();
  const answers = await readJson(request, shape);
  await rateLimit('enrollment-draft:' + user.id, 40, 60);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select event_id from event_settings where event_id = ${EVENT_ID} for update`);
    const [settings] = await tx.select({ stage: s.eventSettings.lifecycle }).from(s.eventSettings).where(eq(s.eventSettings.eventId, EVENT_ID));
    const internal = !hosted() && process.env.HTD_ENROLLMENT === 'local-test' && settings?.stage === 'INTERNAL_TESTING';
    if (settings?.stage !== 'REGISTRATION_OPEN' && !internal) throw forbidden();
    const [application] = await tx.select({ status: s.applications.status }).from(s.applications).where(and(eq(s.applications.eventId, EVENT_ID), eq(s.applications.userId, user.id)));
    if (application?.status === 'accepted') throw forbidden();
    await tx.insert(s.enrollmentDrafts).values({ userId: user.id, answers })
      .onConflictDoUpdate({ target: s.enrollmentDrafts.userId, set: { answers, updatedAt: new Date() } });
  });
  return json({ ok: true, message: l('Ноорог хадгалагдлаа.', 'Draft saved.') });
});
