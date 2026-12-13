import { handle, json, clientIp, readJson, notFound } from '@/server/http';
import { preview, previewCode } from '@/server/darkhan-staff';
import { getDb } from '@/server/db/client';
import { rateLimit } from '@/server/rate-limit';
import { portal } from '@/lib/darkhan';
export const POST = handle(async (req) => {
  if (!portal) throw notFound();
  await rateLimit('staff-preview:' + clientIp(req), 20, 300);
  const { token } = await readJson(req, previewCode);
  return json({ ok: true, ...(await (await getDb()).transaction((tx) => preview(tx, token))) });
});
