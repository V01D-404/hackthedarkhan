// OAuth 2.1 authorization endpoint.
// GET: validates the request; client/redirect errors are never redirected (RFC 6749 §4.1.2.1), other errors go
//      back to the registered redirect URI, and a valid request continues to the consent page.
// POST: the consent decision from that page (signed-in session, same origin, single-use request token).
import { requireUser } from '@/server/auth/session';
import { clientIp, handle, HttpError, json, readJson } from '@/server/http';
import { checkAuthorizeRequest, CONSENT_PATH, decideConsent, decisionInput, requestOrigin } from '@/server/mcp/oauth';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const see = (location: string) =>
  new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

export async function GET(req: Request) {
  try {
    await rateLimit('oauth-authorize:' + clientIp(req), 60, 60);
  } catch (err) {
    if (err instanceof HttpError) return new Response('Too many requests.', { status: 429, headers: { 'cache-control': 'no-store' } });
    throw err;
  }
  const url = new URL(req.url);
  const check = await checkAuthorizeRequest(url.searchParams, requestOrigin(req));
  if (!check.ok && 'redirect' in check) return see(check.redirect);
  // Valid requests and non-redirectable errors are rendered by the consent page (it validates again).
  return see(CONSENT_PATH + url.search);
}

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  await rateLimit('oauth-decision:' + user.id, 20, 60);
  const input = await readJson(req, decisionInput);
  return json({ ok: true, ...(await decideConsent(user, input)) });
});
