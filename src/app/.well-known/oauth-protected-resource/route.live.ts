// RFC 9728 Protected Resource Metadata (root form). The only protected resource is the staff MCP endpoint;
// clients that do not try the path-suffixed document first fall back to this one.
import { oauthJson, oauthPreflight, protectedResourceMetadata, requestOrigin } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';

export const GET = async (req: Request) => oauthJson(protectedResourceMetadata(requestOrigin(req)));
export const OPTIONS = async () => oauthPreflight();
