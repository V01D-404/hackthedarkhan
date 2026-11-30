// POST /api/guide — Tarvaga AI. Local FAQ first. The model only ever sees a fixed, curated public topic and
// the public FAQ (never the user's raw text, profile, guardian, health or submission data).
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { fallback, localAnswer, publicTopic, questions } from '@/features/guide/faq';
import { aiConfigured, reserveAi, textCall } from '@/server/ai';
import { currentUser } from '@/server/auth/session';
import { EVENT_ID, getDb, schema } from '@/server/db/client';
import { clientIp, handle, json, readJson } from '@/server/http';

// Safe public-answer cache: topics are a fixed set of strings, so answers can be shared for a day.
const cache = new Map<string, { answer: string; at: number }>();
const DAY = 86_400_000;

export const POST = handle(async (request: Request) => {
  const { question } = await readJson(request, z.object({ question: z.string().trim().min(1).max(240) }));
  const local = localAnswer(question);
  if (local) return json({ answer: local, source: 'faq' });
  const topic = publicTopic(question);
  if (!topic || !aiConfigured()) return json({ answer: fallback, source: 'fallback' });
  const hit = cache.get(topic);
  if (hit && Date.now() - hit.at < DAY) return json({ answer: hit.answer, source: 'cache' });

  const db = await getDb();
  const [settings] = await db.select().from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID));
  if (!settings?.guideEnabled) return json({ answer: fallback, source: 'fallback' });
  const user = await currentUser();
  const caller = createHash('sha256').update(user?.id ?? clientIp(request)).digest('hex').slice(0, 32);
  const ok = await reserveAi('guide', { global: settings.guideDailyLimit, caller: { key: caller, limit: settings.guideCallerLimit } });
  if (!ok) return json({ answer: fallback, source: 'quota' });
  const answer = await textCall(
    'guide',
    'You are Tarvaga, the small friendly guide of HACK THE DARKHAN. Answer in concise natural Mongolian (max 4 sentences). Offer general suggestions only. Never invent sponsors, prizes, dates, venue, approvals or rules. Public facts: ' + questions.map((item) => item.answer).join(' '),
    topic,
    320,
  );
  if (!answer) return json({ answer: fallback, source: 'fallback' });
  const bounded = answer.slice(0, 1600);
  cache.set(topic, { answer: bounded, at: Date.now() });
  return json({ answer: bounded, source: 'ai' });
});
