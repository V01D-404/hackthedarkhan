// The only place that talks to Anthropic. Server-side, explicit requests only, bounded input and output,
// durable per-bucket quotas in PostgreSQL, token usage aggregated per day, no automatic retries.
// Everything here is optional: without AI_ENABLED=1 and ANTHROPIC_API_KEY every caller has a non-AI path.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { sql } from 'drizzle-orm';
import type { z } from 'zod';
import { getDb } from './db/client';

export type AiBucket = 'guide' | 'matching' | 'review';

/** Configurable model ids. Defaults: an inexpensive Haiku for support and matching, Sonnet for code review. */
export const MODEL: Record<AiBucket, string> = {
  get guide() { return process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5'; },
  get matching() { return process.env.ANTHROPIC_MATCHING_MODEL || 'claude-haiku-5-5'; },
  get review() { return process.env.ANTHROPIC_REVIEW_MODEL || 'claude-sonnet-5-5'; },
};

export const aiConfigured = () => process.env.AI_ENABLED === '1' && !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
function anthropic() {
  // maxRetries 0: a failed call falls back to the non-AI path instead of silently spending again.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 60_000 });
  return client;
}

const day = () => new Date().toISOString().slice(0, 10);

/**
 * Atomically reserve one request in each window (global per day, optionally per caller per day).
 * Returns false (and reserves nothing) when any window is exhausted.
 */
export async function reserveAi(bucket: AiBucket, limits: { global: number; caller?: { key: string; limit: number } }) {
  const db = await getDb();
  const windows: [string, number][] = [[`ai:${bucket}:global:${day()}`, limits.global]];
  if (limits.caller) windows.push([`ai:${bucket}:caller:${day()}:${limits.caller.key}`, limits.caller.limit]);
  return db
    .transaction(async (tx) => {
      for (const [key, limit] of windows) {
        const res = await tx.execute(sql`
          insert into rate_limits (key, count, reset_at) values (${key}, 1, now() + interval '2 days')
          on conflict (key) do update set count = rate_limits.count + 1 where rate_limits.count < ${limit}
          returning count`);
        if (!(res as unknown as { rows: unknown[] }).rows.length || limit <= 0) throw new Error('quota');
      }
      return true;
    })
    .catch(() => false);
}

const tokenLimits: Record<AiBucket, number> = { guide: 150_000, matching: 150_000, review: 1_000_000 };

async function reserveTokens(bucket: AiBucket, estimated: number) {
  const limit = tokenLimits[bucket];
  if (estimated > limit) return false;
  const db = await getDb();
  const result = await db.execute(sql`
    insert into rate_limits (key, count, reset_at) values (${`ai:${bucket}:reserved:${day()}`}, ${estimated}, now() + interval '2 days')
    on conflict (key) do update set count = rate_limits.count + ${estimated}
      where rate_limits.count + ${estimated} <= ${limit}
    returning count`);
  return !!(result as unknown as { rows: unknown[] }).rows.length;
}

export async function recordTokens(bucket: AiBucket, tokens: number) {
  if (!Number.isSafeInteger(tokens) || tokens <= 0) return;
  const db = await getDb();
  await db.execute(sql`
    insert into rate_limits (key, count, reset_at) values (${`ai:${bucket}:tokens:${day()}`}, ${tokens}, now() + interval '400 days')
    on conflict (key) do update set count = rate_limits.count + ${tokens}`);
}

/** Today's usage per bucket (requests and tokens) for the organizer console. */
export async function aiUsageToday() {
  const db = await getDb();
  const res = (await db.execute(sql`select key, count from rate_limits where key like ${`ai:%:${day()}`} or key like ${`guide:%:${day()}`}`)) as unknown as { rows: { key: string; count: number }[] };
  const out: Record<string, { requests: number; tokens: number }> = {};
  for (const r of res.rows) {
    const [, bucket, kind] = r.key.split(':');
    if (r.key.startsWith('guide:')) continue;
    out[bucket] ??= { requests: 0, tokens: 0 };
    if (kind === 'global') out[bucket].requests = Number(r.count);
    if (kind === 'tokens') out[bucket].tokens = Number(r.count);
  }
  return out;
}

export interface AiCall<T> {
  bucket: AiBucket;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
}

/**
 * One structured request. Returns null on any failure, refusal or malformed output — callers fall back.
 * Calls use the configured model without automatic fallbacks.
 */
export async function structuredCall<T>(call: AiCall<T>): Promise<{ data: T; tokens: number; model: string } | null> {
  if (!aiConfigured()) return null;
  const model = MODEL[call.bucket];
  try {
    const format = betaZodOutputFormat(call.schema as never);
    if (!await reserveTokens(call.bucket, Buffer.byteLength(call.system + call.user + JSON.stringify(format)) + call.maxTokens + 512)) return null;
    const response = await anthropic().beta.messages.parse({
      model,
      max_tokens: call.maxTokens,
      system: call.system,
      messages: [{ role: 'user', content: call.user }],
      output_config: { effort: call.effort, format },
    });
    const tokens = (response.usage.input_tokens ?? 0) + (response.usage.output_tokens ?? 0);
    await recordTokens(call.bucket, tokens);
    if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens' || !response.parsed_output) return null;
    return { data: response.parsed_output as T, tokens, model: response.model };
  } catch (err) {
    console.error('[ai]', call.bucket, err instanceof Anthropic.APIError ? `status ${err.status}` : 'request failed');
    return null;
  }
}

/** Plain short text (support guide). Same controls as structuredCall. */
export async function textCall(bucket: AiBucket, system: string, user: string, maxTokens: number): Promise<string | null> {
  if (!aiConfigured()) return null;
  try {
    if (!await reserveTokens(bucket, Buffer.byteLength(system + user) + maxTokens + 128)) return null;
    const response = await anthropic().messages.create({
      model: MODEL[bucket],
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low' },
    });
    await recordTokens(bucket, (response.usage.input_tokens ?? 0) + (response.usage.output_tokens ?? 0));
    if (response.stop_reason === 'refusal') return null;
    const text = response.content.find((b) => b.type === 'text');
    return text && text.type === 'text' ? text.text.trim() : null;
  } catch (err) {
    console.error('[ai]', bucket, err instanceof Anthropic.APIError ? `status ${err.status}` : 'request failed');
    return null;
  }
}
