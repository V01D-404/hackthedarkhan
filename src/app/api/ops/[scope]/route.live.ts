// GET /api/ops/{public|me|judge|crew|organizer} — role-scoped operations read models (see view-ops.ts).
import { currentUser, hasRole } from '@/server/auth/session';
import { forbidden, handle, json, notFound, unauthorized } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { crewOps, judgeOps, meOps, organizerOps, publicOps } from '@/server/view-ops';
import { clientIp } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, ctx: { params: Promise<{ scope: string }> }) => {
  const { scope } = await ctx.params;
  if (scope === 'public') {
    await rateLimit(`ops-public:${clientIp(req)}`, 240, 60);
    return json({ ok: true, data: await publicOps() });
  }
  const user = await currentUser();
  if (!user) throw unauthorized();
  await rateLimit(`ops:${user.id}`, 240, 60);
  switch (scope) {
    case 'me':
      return json({ ok: true, data: await meOps(user) });
    case 'judge':
      if (!hasRole(user, 'judge', 'organizer')) throw forbidden();
      return json({ ok: true, data: await judgeOps(user) });
    case 'crew':
      if (!hasRole(user, 'crew', 'organizer')) throw forbidden();
      return json({ ok: true, data: await crewOps(user) });
    case 'organizer':
      if (!hasRole(user, 'organizer')) throw forbidden();
      return json({ ok: true, data: await organizerOps(user) });
    default:
      throw notFound();
  }
});
