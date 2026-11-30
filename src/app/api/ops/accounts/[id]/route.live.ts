import { requireRole, requireUser } from '@/server/auth/session';
import { handle, json, notFound } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { accountHistory } from '@/server/user-management';

export const GET = handle(async (_request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  requireRole(user, 'admin');
  await rateLimit('account-history:' + user.id, 60, 60);
  const { id } = await ctx.params;
  if (!id || id.length > 100) throw notFound();
  return json({ history: await accountHistory(id) });
});
