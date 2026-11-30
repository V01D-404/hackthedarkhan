// GET  /api/guardian?token=…   what the guardian sees (first name of the participant, policy, state)
// POST /api/guardian { token, decision, name, relation }   confirm or withdraw
import { z } from 'zod';
import { guardianDecide, guardianView } from '@/server/enrollment';
import { bad, clientIp, handle, json, readJson } from '@/server/http';
import { l } from '@/lib/i18n/core';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => {
  await rateLimit(`guardian:${clientIp(req)}`, 60, 600);
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (token.length < 20 || token.length > 200) throw bad(l('Холбоос хүчингүй.', 'Invalid link.'));
  return json({ ok: true, data: await guardianView(token) });
});

export const POST = handle(async (req) => {
  await rateLimit(`guardian:${clientIp(req)}`, 30, 600);
  const input = await readJson(req, z.object({ token: z.string().min(20).max(200), decision: z.enum(['confirm', 'withdraw']), name: z.string().trim().min(2).max(80), relation: z.string().trim().min(2).max(40), agree: z.literal(true) }));
  return json(await guardianDecide(input.token, input));
});
