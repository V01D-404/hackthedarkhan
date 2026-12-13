// Authenticated HTD MCP endpoint (Streamable HTTP, stateless, JSON responses). Same seven read-only tools as
// /api/mcp, but every request needs a bearer credential: an OAuth access token issued for this resource
// (RFC 8707 audience) or an existing `htdmcp_` staff token. Without one: 401 + WWW-Authenticate with
// resource_metadata (RFC 9728). Authority is re-checked on every protected tool call. See docs/mcp.md.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { clientIp, handle } from '@/server/http';
import { bearerCredential, oauthEndpoints, requestOrigin, unauthorizedChallenge, verifyStaffCredential } from '@/server/mcp/oauth';
import { createHtdMcpServer } from '@/server/mcp/server';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const notAllowed = () =>
  new Response(
    JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed. Use POST.' }, id: null }),
    { status: 405, headers: { 'content-type': 'application/json', allow: 'POST', 'cache-control': 'no-store' } },
  );

export const GET = async () => notAllowed();
export const DELETE = async () => notAllowed();

// handle(): cross-origin browser requests are refused (DNS rebinding); cookies are never used for MCP auth.
export const POST = handle(async (req: Request) => {
  await rateLimit('mcp-staff:' + clientIp(req), 120, 60);
  const origin = requestOrigin(req);
  const resource = oauthEndpoints(origin).resource;
  const raw = bearerCredential(req);
  if (!raw) return unauthorizedChallenge(origin, raw === '' ? 'invalid_token' : undefined);
  if (!(await verifyStaffCredential(raw, resource))) return unauthorizedChallenge(origin, 'invalid_token');
  const server = createHtdMcpServer({ bearer: null, staff: () => verifyStaffCredential(raw, resource) });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 64 * 1024,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(req);
    response.headers.set('cache-control', 'no-store');
    return response;
  } finally {
    void server.close();
  }
});
