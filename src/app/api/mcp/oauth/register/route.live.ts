// RFC 7591 Dynamic Client Registration (open registration, rate-limited and capped; clients expire unused).
import { clientIp } from '@/server/http';
import { OAuthError, oauthEndpoint, oauthJson, oauthPreflight, registerClient } from '@/server/mcp/oauth';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = oauthEndpoint(async (req) => {
  await rateLimit('oauth-register:' + clientIp(req), 10, 3600);
  await rateLimit('oauth-register:all', 100, 3600);
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    throw new OAuthError('invalid_client_metadata', 'Use application/json.');
  }
  const text = await req.text();
  if (text.length > 8 * 1024) throw new OAuthError('invalid_client_metadata', 'Request too large.');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new OAuthError('invalid_client_metadata', 'Malformed JSON.');
  }
  return oauthJson(await registerClient(body), 201);
});
export const OPTIONS = async () => oauthPreflight();
