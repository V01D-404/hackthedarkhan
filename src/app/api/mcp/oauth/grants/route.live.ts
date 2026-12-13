// Own OAuth connections (grants) for the organizer «AI холболт (MCP)» tab: list with the endpoints to copy, revoke.
import { requireUser } from '@/server/auth/session';
import { forbidden, handle, json, readJson } from '@/server/http';
import { grantRevokeInput, listOAuthGrants, oauthEndpoints, requestOrigin, revokeOAuthGrant } from '@/server/mcp/oauth';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

async function staffUser() {
  const user = await requireUser();
  if (!user.emailVerified || !user.mfa.passed) throw forbidden();
  return user;
}

export const GET = handle(async (req: Request) => {
  const user = await staffUser();
  await rateLimit('mcp-oauth-read:' + user.id, 60, 60);
  const items = await withActor(user, (tx, actor) => listOAuthGrants(tx, actor));
  const e = oauthEndpoints(requestOrigin(req));
  return json({ ok: true, endpoints: { public: e.publicMcp, staff: e.resource }, items });
});

export const DELETE = handle(async (req: Request) => {
  const user = await staffUser();
  await rateLimit('mcp-oauth-write:' + user.id, 10, 300);
  const data = await readJson(req, grantRevokeInput);
  return json({ ok: true, item: await withActor(user, (tx, actor) => revokeOAuthGrant(tx, actor, data.id)) });
});
