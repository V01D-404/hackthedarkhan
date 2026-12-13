// Own MCP bearer tokens for organizers/admins: list, create (shown once), revoke. Session + MFA + same-origin.
import { requireUser } from '@/server/auth/session';
import { forbidden, handle, json, readJson } from '@/server/http';
import { createMcpToken, listMcpTokens, revokeMcpToken, tokenCreateInput, tokenRevokeInput } from '@/server/mcp/auth';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

async function staffUser() {
  const user = await requireUser();
  if (!user.emailVerified || !user.mfa.passed) throw forbidden();
  return user;
}

export const GET = handle(async () => {
  const user = await staffUser();
  await rateLimit('mcp-tokens-read:' + user.id, 60, 60);
  return json({ ok: true, items: await withActor(user, (tx, actor) => listMcpTokens(tx, actor)) });
});

export const POST = handle(async (req: Request) => {
  const user = await staffUser();
  await rateLimit('mcp-tokens-write:' + user.id, 10, 300);
  const data = await readJson(req, tokenCreateInput);
  // Exclusive lock on the caller's account row keeps the five-active-token cap under concurrent requests.
  const item = await withActor(user, (tx, actor) => createMcpToken(tx, actor, data), user.id);
  return json({ ok: true, item }, 201);
});

export const DELETE = handle(async (req: Request) => {
  const user = await staffUser();
  await rateLimit('mcp-tokens-write:' + user.id, 10, 300);
  const data = await readJson(req, tokenRevokeInput);
  return json({ ok: true, item: await withActor(user, (tx, actor) => revokeMcpToken(tx, actor, data.id)) });
});
