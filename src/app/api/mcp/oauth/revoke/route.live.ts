// RFC 7009 token revocation. A refresh token revokes its whole grant.
import { clientIp } from '@/server/http';
import { oauthEndpoint, oauthPreflight, revocationRequest } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = oauthEndpoint((req) => revocationRequest(req, clientIp(req)));
export const OPTIONS = async () => oauthPreflight();
