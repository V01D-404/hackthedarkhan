// RFC 9728 Protected Resource Metadata for the resource <origin>/api/mcp/staff (path-suffixed form, §3.1).
import { oauthJson, oauthPreflight, protectedResourceMetadata, requestOrigin } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';

export const GET = async (req: Request) => oauthJson(protectedResourceMetadata(requestOrigin(req)));
export const OPTIONS = async () => oauthPreflight();
