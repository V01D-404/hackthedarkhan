// HTD MCP endpoint (Streamable HTTP, stateless, JSON responses). Read-only tools only; see docs/mcp.md.
// Authentication for staff tools is a bearer token checked per tool call; cookies are never used here.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { clientIp, handle, HttpError } from '@/server/http';
import { bearerToken } from '@/server/mcp/auth';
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

// handle(): cross-origin browser requests are refused (DNS-rebinding/CSRF defence); errors become safe JSON.
export const POST = handle(async (req: Request) => {
  try {
    await rateLimit('mcp:' + clientIp(req), 120, 60);
  } catch (err) {
    // Over the limit: refuse. Database unreachable: continue, every tool then reports 'unknown'/unavailable.
    if (err instanceof HttpError) throw err;
  }
  const server = createHtdMcpServer({ bearer: bearerToken(req) });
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
