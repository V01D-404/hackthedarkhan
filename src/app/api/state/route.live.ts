// GET /api/state — the caller's role-scoped read model (also serves anonymous visitors: public data only).
import { currentUser } from '@/server/auth/session';
import { handle, json } from '@/server/http';
import { buildView } from '@/server/view';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const user = await currentUser();
  const { state, extra } = await buildView(user);
  return json({ ok: true, mode: 'live', user: user && { id: user.id, email: user.email, displayName: user.displayName, roles: user.roles, emailVerified: user.emailVerified, isFixture: user.isFixture, isOwner: user.isOwner, mfa: user.mfa }, state, extra });
});
