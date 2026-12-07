import { statusInput } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { clientIp, handle, json, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { setIncident, statusOverview } from '@/server/os-status';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = handle(async req => {
  try {
    await rateLimit('status-read:' + clientIp(req), 90, 60);
    return json({ ok: true, ...await statusOverview() });
  } catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 429) throw error;
    return json({ ok: false, database: 'unavailable', incidents: [], checkedAt: new Date().toISOString() }, 503);
  }
});

export const PUT = handle(async req => {
  const user = await requireUser();
  await rateLimit('status-update:' + user.id, 20, 60);
  const input = await readJson(req, statusInput);
  return json({ ok: true, item: await withActor(user, (tx, actor) => setIncident(tx, actor, input)) });
});
