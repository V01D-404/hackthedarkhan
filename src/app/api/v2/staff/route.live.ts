import { handle, json, readJson, notFound } from '@/server/http';
import { requireUser } from '@/server/auth/session';
import { withActor } from '@/server/os-management';
import { staffInvite, staffLink } from '@/server/darkhan-staff';
import { rateLimit } from '@/server/rate-limit';
import { requireSpace } from '@/server/darkhan-host-guard';
import { LOGIN_HOST, portalRoutingEnabled } from '@/server/portal-hosts';
import { portal } from '@/lib/darkhan';
export const POST = handle(async (req) => {
  if (!portal) throw notFound();
  const user = await requireUser();
  await rateLimit('event-staff:' + user.id, 15, 300);
  const data = await readJson(req, staffLink);
  // Claiming an invitation is account-level (login host); issuing and approving belong to the admin space.
  if (data.action !== 'claim') requireSpace(user.space, ['admin']);
  const result = await withActor(
    user,
    (tx, a) => staffInvite(tx, a, data),
    data.action === 'claim' ? user.id : undefined,
  );
  const origin = portalRoutingEnabled() ? 'https://' + LOGIN_HOST : '';
  return json({ ok: true, ...result, origin });
});
