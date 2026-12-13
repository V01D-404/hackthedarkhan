// RFC 8414 Authorization Server Metadata. The issuer is the site origin (no path component).
import { authorizationServerMetadata, oauthJson, oauthPreflight, requestOrigin } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';

export const GET = async (req: Request) => oauthJson(authorizationServerMetadata(requestOrigin(req)));
export const OPTIONS = async () => oauthPreflight();
