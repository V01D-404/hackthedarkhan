// OAuth 2.1 token endpoint: authorization_code (+PKCE) and refresh_token (rotation, reuse detection).
import { clientIp } from '@/server/http';
import { oauthEndpoint, oauthPreflight, tokenRequest } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = oauthEndpoint((req) => tokenRequest(req, clientIp(req)));
export const OPTIONS = async () => oauthPreflight();
