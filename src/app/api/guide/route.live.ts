import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { fallback, localAnswer, publicTopic, questions } from '@/features/guide/faq';
import { currentUser } from '@/server/auth/session';
import { EVENT_ID, getDb, schema } from '@/server/db/client';
import { clientIp, handle, json, readJson } from '@/server/http';

export const POST = handle(async (request: Request) => {
  const { question } = await readJson(request, z.object({ question: z.string().trim().min(1).max(240) }));
  const local = localAnswer(question);
  if (local) return json({ answer: local });
  const topic = publicTopic(question);
  const { AI_ENABLED, ANTHROPIC_API_KEY, ANTHROPIC_MODEL } = process.env;
  if (!topic || AI_ENABLED !== '1' || !ANTHROPIC_API_KEY || !ANTHROPIC_MODEL) return json({ answer: fallback });

  try {
    const user = await currentUser();
    const identity = user?.id ?? clientIp(request);
    const digest = createHash('sha256').update(identity).digest('hex');
    const day = new Date().toISOString().slice(0, 10);
    const db = await getDb();
    const [settings] = await db.select({ enabled: schema.eventSettings.guideEnabled }).from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID));
    if (!settings?.enabled) return json({ answer: fallback });
    const reserved = await db.transaction(async (tx) => {
      for (const [key, limit] of [[`guide:global:${day}`, 100], [`guide:caller:${day}:${digest}`, 10]] as const) {
        const result = await tx.execute(sql`
          insert into rate_limits (key, count, reset_at) values (${key}, 1, now() + interval '2 days')
          on conflict (key) do update set count = rate_limits.count + 1 where rate_limits.count < ${limit}
          returning count
        `);
        if (!(result as { rows: unknown[] }).rows.length) throw new Error('Guide quota');
      }
      return true;
    }).catch(() => false);
    if (!reserved) return json({ answer: fallback });
    // Only send a fixed question and public FAQ. User text and account fields never reach the provider.
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 280,
        system: 'Answer in concise Mongolian. Offer general suggestions only. Never invent sponsors, prizes, dates, venue, approval or rules. Public facts: ' + questions.map((item) => item.answer).join(' '),
        messages: [{ role: 'user', content: topic }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return json({ answer: fallback });
    const body = await response.json() as { content?: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number } };
    const tokens = (body.usage?.input_tokens ?? 0) + (body.usage?.output_tokens ?? 0);
    if (Number.isSafeInteger(tokens) && tokens > 0) {
      await db.execute(sql`
        insert into rate_limits (key, count, reset_at) values (${`guide:tokens:${day}`}, ${tokens}, now() + interval '2 days')
        on conflict (key) do update set count = rate_limits.count + ${tokens}
      `);
    }
    return json({ answer: body.content?.find((item) => item.type === 'text')?.text?.trim().slice(0, 1600) || fallback });
  } catch {
    return json({ answer: fallback });
  }
});
