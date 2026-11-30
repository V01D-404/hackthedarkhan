// GET /api/certificates/{code} — public verification of a certificate (after results are published).
import { clientIp, handle, json, notFound } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { verifyCertificate } from '@/server/view-ops';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, ctx: { params: Promise<{ code: string }> }) => {
  await rateLimit(`cert:${clientIp(req)}`, 60, 600);
  const cert = await verifyCertificate((await ctx.params).code.toUpperCase());
  if (!cert) throw notFound();
  return json({ ok: true, data: cert });
});
