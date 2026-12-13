// HTD MCP OAuth 2.1 test. Disposable, empty local PostgreSQL only (htd_oauth). No .env loading, synthetic data only.
// Run: DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_oauth HTD_ENROLLMENT=local-test node --import tsx scripts/test-oauth.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { and, eq, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { extractWWWAuthenticateParams, UnauthorizedError, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  OAuthMetadataSchema,
  OAuthProtectedResourceMetadataSchema,
  type OAuthClientInformationMixed,
  type OAuthClientMetadata,
  type OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { DARKHAN as id } from '../src/lib/darkhan';
import { hashToken, newToken } from '../src/server/auth/password';
import type { SessionUser } from '../src/server/auth/session';
import { getDb, schema as s } from '../src/server/db/client';
import { createMcpToken } from '../src/server/mcp/auth';
import {
  checkAuthorizeRequest,
  decideConsent,
  listOAuthGrants,
  MAX_ACTIVE_CLIENTS,
  OAUTH_SCOPE,
  prepareConsent,
  redirectMatches,
  revokeOAuthGrant,
  verifyStaffCredential,
} from '../src/server/mcp/oauth';
import { createHtdMcpServer } from '../src/server/mcp/server';
import { loadActor } from '../src/server/os-access';
import * as prmRoot from '../src/app/.well-known/oauth-protected-resource/route.live';
import * as prmStaff from '../src/app/.well-known/oauth-protected-resource/api/mcp/staff/route.live';
import * as asMeta from '../src/app/.well-known/oauth-authorization-server/route.live';
import * as registerRoute from '../src/app/api/mcp/oauth/register/route.live';
import * as tokenRoute from '../src/app/api/mcp/oauth/token/route.live';
import * as revokeRoute from '../src/app/api/mcp/oauth/revoke/route.live';
import * as authorizeRoute from '../src/app/api/mcp/oauth/authorize/route.live';
import * as staffRoute from '../src/app/api/mcp/staff/route.live';
import * as publicRoute from '../src/app/api/mcp/route.live';

let passed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  await fn();
  passed++;
  console.log('ok', passed, '-', name);
};

const ORIGIN = 'http://localhost:3000';
const RESOURCE = ORIGIN + '/api/mcp/staff';
const PRM_URL = ORIGIN + '/.well-known/oauth-protected-resource/api/mcp/staff';
const LOOPBACK_CB = 'http://127.0.0.1:33418/callback';
const PROTECTED = ['get_operations_summary', 'get_team_coverage_summary'];

type Handler = (req: Request) => Promise<Response>;
const routes: Record<string, Partial<Record<string, Handler>>> = {
  '/.well-known/oauth-protected-resource': { GET: prmRoot.GET, OPTIONS: prmRoot.OPTIONS },
  '/.well-known/oauth-protected-resource/api/mcp/staff': { GET: prmStaff.GET },
  '/.well-known/oauth-authorization-server': { GET: asMeta.GET },
  '/api/mcp/oauth/register': { POST: registerRoute.POST },
  '/api/mcp/oauth/token': { POST: tokenRoute.POST },
  '/api/mcp/oauth/revoke': { POST: revokeRoute.POST },
  '/api/mcp/oauth/authorize': { GET: authorizeRoute.GET },
  '/api/mcp/staff': { POST: staffRoute.POST },
  '/api/mcp': { POST: publicRoute.POST },
};
/** In-process "network": requests go straight to the Next route handlers. */
const router = async (input: string | URL | Request, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const handler = routes[new URL(req.url).pathname]?.[req.method];
  return handler ? handler(req) : new Response('not found', { status: 404 });
};

const pkce = () => {
  const verifier = newToken(32);
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};
const form = (path: string, params: Record<string, string>, headers: Record<string, string> = {}) =>
  router(ORIGIN + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(params).toString(),
  });
const register = (body: unknown, raw = false) =>
  router(ORIGIN + '/api/mcp/oauth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw ? (body as string) : JSON.stringify(body),
  });
const rpc = (url: string, bearer: string | null, name = 'get_operations_summary') =>
  router(url, {
    method: 'POST',
    headers: {
      ...(bearer != null ? { authorization: 'Bearer ' + bearer } : {}),
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } }),
  });
const toolResult = async (res: Response) => ((await res.json()) as { result: CallToolResult }).result;

class MemoryProvider implements OAuthClientProvider {
  info?: OAuthClientInformationMixed;
  saved?: OAuthTokens;
  verifier = '';
  lastUrl?: URL;
  get redirectUrl() {
    return LOOPBACK_CB;
  }
  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Туршилт Inspector',
      redirect_uris: [LOOPBACK_CB],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    };
  }
  state() {
    return 'sdk-state-1';
  }
  clientInformation() {
    return this.info;
  }
  saveClientInformation(info: OAuthClientInformationMixed) {
    this.info = info;
  }
  tokens() {
    return this.saved;
  }
  saveTokens(tokens: OAuthTokens) {
    this.saved = tokens;
  }
  redirectToAuthorization(url: URL) {
    this.lastUrl = url;
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    return this.verifier;
  }
}

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/htd_oauth');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  assert(!process.env.VERCEL && !process.env.HTD_HOSTED && process.env.HTD_PORTAL_ROUTING !== '1', 'must not run hosted');
  process.env.RATE_LIMIT_SCALE = '50';
  delete process.env.APP_URL;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();

  // ── synthetic fixtures ──────────────────────────────────────────────
  const mk = (tag: string, extra: Partial<typeof s.users.$inferInsert> = {}) => ({
    email: `oauth-${tag}@fixture.test`,
    passwordHash: 'fixture',
    emailVerifiedAt: new Date(Date.now() - 86_400_000),
    totpEnabledAt: new Date(Date.now() - 86_400_000),
    isFixture: true,
    ...extra,
  });
  const [organizer, outsider, judge, unverified] = await db
    .insert(s.users)
    .values([mk('organizer'), mk('outsider'), mk('judge'), mk('unverified', { emailVerifiedAt: null })])
    .returning();
  await db.insert(s.userProfiles).values([organizer, outsider, judge, unverified].map((u, i) => ({ userId: u.id, displayName: 'Туршилт Хүн ' + i })));
  await db.insert(s.scopedRoleGrants).values([
    { userId: organizer.id, role: 'organizer', eventId: id },
    { userId: outsider.id, role: 'participant', eventId: id },
    { userId: judge.id, role: 'judge', eventId: id },
    { userId: unverified.id, role: 'organizer', eventId: id },
  ]);
  const sessionUser = async (u: typeof organizer, opts: { mfa?: boolean; verified?: boolean } = {}): Promise<SessionUser> => {
    const mfa = opts.mfa ?? true;
    const [session] = await db
      .insert(s.sessions)
      .values({ tokenHash: hashToken(newToken()), userId: u.id, expiresAt: new Date(Date.now() + 86_400_000), mfaAt: mfa ? new Date() : null })
      .returning();
    return {
      id: u.id,
      email: u.email,
      displayName: 'Туршилт',
      emailVerified: opts.verified ?? true,
      roles: [],
      isFixture: true,
      mfa: { enabled: true, passed: mfa, staffPending: false },
      sessionId: session.id,
    };
  };
  const orgUser = await sessionUser(organizer);
  const orgOtherSession = await sessionUser(organizer);
  const orgNoMfa = await sessionUser(organizer, { mfa: false });
  const outsiderUser = await sessionUser(outsider);
  const judgeUser = await sessionUser(judge);
  const unverifiedUser = await sessionUser(unverified, { verified: false });

  const secrets = [organizer.email, outsider.email, organizer.id, 'Туршилт Хүн'];
  const assertClean = (label: string, value: unknown) => {
    const text = JSON.stringify(value);
    for (const secret of secrets) assert(!text.includes(secret), `${label} leaked fixture data`);
    assert(!/htdmcp_|htdat_|htdrt_|htdac_|@fixture\.test/i.test(text), `${label} leaked token/email material`);
  };

  // ── metadata ───────────────────────────────────────────────────────
  await check('RFC 9728 protected resource metadata (path-suffixed and root) and RFC 8414 server metadata', async () => {
    for (const path of ['/.well-known/oauth-protected-resource/api/mcp/staff', '/.well-known/oauth-protected-resource']) {
      const res = await router(ORIGIN + path);
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
      const prm = OAuthProtectedResourceMetadataSchema.parse(await res.json());
      assert.equal(prm.resource, RESOURCE);
      assert.deepEqual(prm.authorization_servers, [ORIGIN]);
      assert.deepEqual(prm.scopes_supported, [OAUTH_SCOPE]);
      assert.deepEqual(prm.bearer_methods_supported, ['header']);
    }
    const res = await router(ORIGIN + '/.well-known/oauth-authorization-server');
    assert.equal(res.status, 200);
    const md = OAuthMetadataSchema.parse(await res.json());
    assert.equal(md.issuer, ORIGIN);
    assert.equal(md.authorization_endpoint, ORIGIN + '/api/mcp/oauth/authorize');
    assert.equal(md.token_endpoint, ORIGIN + '/api/mcp/oauth/token');
    assert.equal(md.registration_endpoint, ORIGIN + '/api/mcp/oauth/register');
    assert.equal(md.revocation_endpoint, ORIGIN + '/api/mcp/oauth/revoke');
    assert.deepEqual(md.code_challenge_methods_supported, ['S256']);
    assert.deepEqual(md.response_types_supported, ['code']);
    assert.deepEqual(md.grant_types_supported, ['authorization_code', 'refresh_token']);
    assert.equal((md as Record<string, unknown>).authorization_response_iss_parameter_supported, true);
    const pre = await prmRoot.OPTIONS();
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('access-control-allow-headers') ?? '', /authorization/);
  });

  await check('staff endpoint: 401 with WWW-Authenticate resource_metadata; 405 for GET/DELETE; cross-origin 403', async () => {
    const none = await rpc(RESOURCE, null);
    assert.equal(none.status, 401);
    const header = none.headers.get('www-authenticate') ?? '';
    assert.match(header, /^Bearer /);
    const params = extractWWWAuthenticateParams(none);
    assert.equal(params.resourceMetadataUrl?.toString(), PRM_URL);
    assert.equal(params.scope, OAUTH_SCOPE);
    assert.equal(params.error, undefined);
    for (const bad of ['garbage', 'htdat_' + 'x'.repeat(43), 'htdmcp_' + 'y'.repeat(43)]) {
      const res = await rpc(RESOURCE, bad);
      assert.equal(res.status, 401, bad.slice(0, 6));
      assert.equal(extractWWWAuthenticateParams(res).error, 'invalid_token');
    }
    const malformed = await router(RESOURCE, { method: 'POST', headers: { authorization: 'Basic abc', 'content-type': 'application/json' }, body: '{}' });
    assert.equal(malformed.status, 401);
    assert.equal((await staffRoute.GET()).status, 405);
    assert.equal((await staffRoute.DELETE()).status, 405);
    const cross = await staffRoute.POST(new Request(RESOURCE, {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example', 'content-type': 'application/json' },
      body: '{}',
    }));
    assert.equal(cross.status, 403);
  });

  // ── dynamic client registration ────────────────────────────────────
  await check('DCR refuses bad redirect URIs and unsupported metadata', async () => {
    const bad = [
      ['http://evil.example/cb'],
      ['javascript:alert(1)'],
      ['https://client.example/cb#frag'],
      ['myapp://callback'],
      ['https://user:pw@client.example/cb'],
      ['http://localhost.evil.example/cb'],
      [],
      ['https://a.example/1', 'https://a.example/2', 'https://a.example/3', 'https://a.example/4', 'https://a.example/5', 'https://a.example/6'],
    ];
    for (const uris of bad) {
      const res = await register({ redirect_uris: uris, token_endpoint_auth_method: 'none' });
      assert.equal(res.status, 400, JSON.stringify(uris));
      assert.equal((await res.json()).error, 'invalid_redirect_uri', JSON.stringify(uris));
    }
    for (const meta of [
      { token_endpoint_auth_method: 'private_key_jwt' },
      { grant_types: ['client_credentials'] },
      { response_types: ['token'] },
      { scope: 'htd.staff.write' },
    ]) {
      const res = await register({ redirect_uris: ['https://client.example/cb'], ...meta });
      assert.equal(res.status, 400, JSON.stringify(meta));
      assert.equal((await res.json()).error, 'invalid_client_metadata');
    }
    const notJson = await register('{not json', true);
    assert.equal(notJson.status, 400);
  });

  const registered = async (body: Record<string, unknown>) => {
    const res = await register(body);
    assert.equal(res.status, 201);
    return (await res.json()) as { client_id: string; client_secret?: string; token_endpoint_auth_method: string; client_name: string };
  };
  const pub = await registered({ client_name: 'Туршилт клиент‮', redirect_uris: ['https://client.example/cb', LOOPBACK_CB], token_endpoint_auth_method: 'none' });
  const other = await registered({ client_name: 'Өөр клиент', redirect_uris: ['https://other.example/cb'], token_endpoint_auth_method: 'none' });
  const conf = await registered({ client_name: 'Нууц клиент', redirect_uris: ['https://conf.example/cb'] });
  await check('DCR issues public and confidential clients; secrets hashed at rest; names sanitised', async () => {
    assert.match(pub.client_id, /^htdc_[A-Za-z0-9_-]{22}$/);
    assert.equal(pub.client_secret, undefined);
    assert.equal(pub.client_name, 'Туршилт клиент');
    assert.equal(conf.token_endpoint_auth_method, 'client_secret_basic');
    assert.match(conf.client_secret ?? '', /^htdcs_/);
    const [row] = await db.select().from(s.osOauthClients).where(eq(s.osOauthClients.id, conf.client_id));
    assert.equal(row.secretHash, hashToken(conf.client_secret!));
    assert(!JSON.stringify(row).includes(conf.client_secret!));
    assert(row.expiresAt.getTime() - Date.now() <= 86_400_000 + 5000, 'unused clients expire within a day');
  });
  await check('redirect matching: exact, loopback any port only for http loopback', () => {
    assert(redirectMatches(['https://client.example/cb'], 'https://client.example/cb'));
    assert(!redirectMatches(['https://client.example/cb'], 'https://client.example/cb2'));
    assert(!redirectMatches(['https://client.example/cb'], 'https://client.example:8443/cb'));
    assert(redirectMatches([LOOPBACK_CB], 'http://127.0.0.1:50000/callback'));
    assert(!redirectMatches([LOOPBACK_CB], 'http://127.0.0.1:50000/other'));
    assert(!redirectMatches([LOOPBACK_CB], 'http://localhost:33418/callback'));
  });

  // ── authorization request validation ──────────────────────────────
  const authParams = (clientId: string, redirectUri: string, challenge: string, extra: Record<string, string> = {}) =>
    new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: 'state-' + newToken(6),
      scope: OAUTH_SCOPE,
      resource: RESOURCE,
      ...extra,
    });
  const authorizeGet = (params: URLSearchParams) => authorizeRoute.GET(new Request(ORIGIN + '/api/mcp/oauth/authorize?' + params));
  await check('authorization endpoint: bad client/redirect never redirect; other errors return to client with state + iss', async () => {
    const { challenge } = pkce();
    const unknown = await authorizeGet(authParams('htdc_' + 'A'.repeat(22), 'https://client.example/cb', challenge));
    assert.equal(unknown.status, 303);
    assert.match(unknown.headers.get('location') ?? '', /^\/oauth\/authorize\?/);
    const wrongRedirect = await authorizeGet(authParams(pub.client_id, 'https://evil.example/cb', challenge));
    assert.match(wrongRedirect.headers.get('location') ?? '', /^\/oauth\/authorize\?/);
    const r = await checkAuthorizeRequest(authParams(pub.client_id, 'https://evil.example/cb', challenge), ORIGIN);
    assert(!r.ok && 'error' in r && r.error === 'invalid_redirect_uri');
    const cases: [Record<string, string>, string][] = [
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ code_challenge: 'short' }, 'invalid_request'],
      [{ response_type: 'token' }, 'unsupported_response_type'],
      [{ scope: 'admin' }, 'invalid_scope'],
      [{ resource: ORIGIN + '/api/mcp' }, 'invalid_target'],
      [{ resource: 'https://other.example/api/mcp/staff' }, 'invalid_target'],
    ];
    for (const [extra, error] of cases) {
      const params = authParams(pub.client_id, 'https://client.example/cb', challenge, extra);
      const res = await authorizeGet(params);
      assert.equal(res.status, 303);
      const loc = new URL(res.headers.get('location')!);
      assert.equal(loc.origin + loc.pathname, 'https://client.example/cb', JSON.stringify(extra));
      assert.equal(loc.searchParams.get('error'), error, JSON.stringify(extra));
      assert.equal(loc.searchParams.get('state'), params.get('state'));
      assert.equal(loc.searchParams.get('iss'), ORIGIN);
    }
    const noMethod = authParams(pub.client_id, 'https://client.example/cb', challenge);
    noMethod.delete('code_challenge_method');
    assert.equal(new URL((await authorizeGet(noMethod)).headers.get('location')!).searchParams.get('error'), 'invalid_request');
    const ok = await authorizeGet(authParams(pub.client_id, 'https://client.example/cb', challenge));
    assert.match(ok.headers.get('location') ?? '', /^\/oauth\/authorize\?/);
  });

  /** Simulates the consent page + Allow click for `user` and returns the code delivered to the redirect URI. */
  const authorize = async (user: SessionUser, clientId: string, redirectUri: string, extra: Record<string, string> = {}) => {
    const { verifier, challenge } = pkce();
    const params = authParams(clientId, redirectUri, challenge, extra);
    const checked = await checkAuthorizeRequest(params, ORIGIN);
    assert(checked.ok, 'authorize request valid');
    const view = await prepareConsent(user, checked.request);
    assert.equal(view.status, 'ready');
    const { redirect } = await decideConsent(user, { request: (view as { requestToken: string }).requestToken, decision: 'allow' });
    const url = new URL(redirect);
    assert.equal(url.searchParams.get('state'), params.get('state'));
    assert.equal(url.searchParams.get('iss'), ORIGIN);
    return { code: url.searchParams.get('code')!, verifier };
  };
  const exchange = (clientId: string, code: string, verifier: string, extra: Record<string, string> = {}, headers: Record<string, string> = {}) =>
    form('/api/mcp/oauth/token', { grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: 'https://client.example/cb', ...extra }, headers);
  const refreshWith = (clientId: string, refreshToken: string, extra: Record<string, string> = {}) =>
    form('/api/mcp/oauth/token', { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken, ...extra });
  type Tokens = { access_token: string; refresh_token: string; token_type: string; expires_in: number; scope: string };
  const tokensFor = async (user = orgUser) => {
    const { code, verifier } = await authorize(user, pub.client_id, 'https://client.example/cb');
    const res = await exchange(pub.client_id, code, verifier);
    assert.equal(res.status, 200);
    return (await res.json()) as Tokens;
  };
  const staffOk = async (access: string, url = RESOURCE) => {
    const res = await rpc(url, access);
    if (res.status !== 200) return false;
    const r = await toolResult(res);
    return !r.isError && !!r.structuredContent;
  };

  // ── consent rules ──────────────────────────────────────────────────
  await check('non-staff, unverified and non-MFA users cannot authorise; decisions are bound to user + session, single use', async () => {
    const { challenge } = pkce();
    const checked = await checkAuthorizeRequest(authParams(pub.client_id, 'https://client.example/cb', challenge), ORIGIN);
    assert(checked.ok);
    for (const u of [outsiderUser, judgeUser]) assert.equal((await prepareConsent(u, checked.request)).status, 'forbidden');
    assert.equal((await prepareConsent(unverifiedUser, checked.request)).status, 'verify');
    const noMfa = await prepareConsent(orgNoMfa, checked.request);
    assert.equal(noMfa.status, 'mfa');
    assert.equal(new URL((noMfa as { denyUrl: string }).denyUrl).searchParams.get('error'), 'access_denied');
    const view = (await prepareConsent(orgUser, checked.request)) as { status: 'ready'; requestToken: string };
    assert.equal(view.status, 'ready');
    await assert.rejects(decideConsent(outsiderUser, { request: view.requestToken, decision: 'allow' }), { status: 400 });
    await assert.rejects(decideConsent(orgOtherSession, { request: view.requestToken, decision: 'allow' }), { status: 400 });
    await assert.rejects(decideConsent(orgNoMfa, { request: view.requestToken, decision: 'allow' }), { status: 403 });
    const denied = new URL((await decideConsent(orgUser, { request: view.requestToken, decision: 'deny' })).redirect);
    assert.equal(denied.searchParams.get('error'), 'access_denied');
    assert.equal(denied.searchParams.get('iss'), ORIGIN);
    assert.equal(denied.searchParams.get('code'), null);
    await assert.rejects(decideConsent(orgUser, { request: view.requestToken, decision: 'allow' }), { status: 400 });
    // An organizer whose role is removed between consent screen and Allow is refused.
    const again = (await prepareConsent(orgUser, checked.request)) as { requestToken: string };
    await db.delete(s.scopedRoleGrants).where(and(eq(s.scopedRoleGrants.userId, organizer.id), eq(s.scopedRoleGrants.role, 'organizer')));
    await assert.rejects(decideConsent(orgUser, { request: again.requestToken, decision: 'allow' }), { status: 403 });
    await db.insert(s.scopedRoleGrants).values({ userId: organizer.id, role: 'organizer', eventId: id });
  });

  await check('admin-only account (no organizer grant) cannot authorise or call protected tools', async () => {
    // Darkhan admin grants confer only org.read/event.read/role.manage (os-access); MCP staff needs event.manage.
    const [admin, superAdmin] = await db.insert(s.users).values([mk('admin'), mk('superadmin')]).returning();
    process.env.HTD_ZEVQORA_ADMINS = admin.email + ',' + superAdmin.email; // allowlisted: the refusal is about the permission
    const [event] = await db.select({ org: s.events.organizationId }).from(s.events).where(eq(s.events.id, id));
    await db.insert(s.scopedRoleGrants).values([
      { userId: admin.id, role: 'admin', organizationId: event.org },
      { userId: superAdmin.id, role: 'super_admin' },
    ]);
    const adminUser = await sessionUser(admin);
    const { challenge } = pkce();
    const checked = await checkAuthorizeRequest(authParams(pub.client_id, 'https://client.example/cb', challenge), ORIGIN);
    assert(checked.ok);
    assert.equal((await prepareConsent(adminUser, checked.request)).status, 'forbidden');
    assert.equal((await prepareConsent(await sessionUser(superAdmin), checked.request)).status, 'forbidden');
    // Even a credential that exists for the account (e.g. issued before the role change) is refused per call.
    const [grant] = await db
      .insert(s.osOauthGrants)
      .values({ eventId: id, clientId: pub.client_id, userId: admin.id, scope: OAUTH_SCOPE, resource: RESOURCE, expiresAt: new Date(Date.now() + 86_400_000) })
      .returning();
    const access = 'htdat_' + newToken(32);
    await db.insert(s.osOauthTokens).values({ grantId: grant.id, kind: 'access', hash: hashToken(access), expiresAt: new Date(Date.now() + 3600_000) });
    assert.equal(await verifyStaffCredential(access, RESOURCE), false);
    assert.equal((await rpc(RESOURCE, access)).status, 401);
    const adminActor = await db.transaction((tx) => loadActor(tx, adminUser));
    await assert.rejects(db.transaction((tx) => createMcpToken(tx, adminActor, { label: 'Туршилт', days: 1 })), { status: 403 });
    delete process.env.HTD_ZEVQORA_ADMINS;
  });

  // ── full flow through the MCP SDK client ───────────────────────────
  await check('full flow with the MCP SDK client: 401 → discovery → DCR → authorize (consent) → PKCE code exchange → tools', async () => {
    const provider = new MemoryProvider();
    const first = new Client({ name: 'htd-oauth-test', version: '0.0.0' });
    await assert.rejects(first.connect(new StreamableHTTPClientTransport(new URL(RESOURCE), { authProvider: provider, fetch: router })), UnauthorizedError);
    assert(provider.info?.client_id && provider.lastUrl, 'registered and redirected');
    const authUrl = provider.lastUrl!;
    assert.equal(authUrl.origin + authUrl.pathname, ORIGIN + '/api/mcp/oauth/authorize');
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(authUrl.searchParams.get('resource'), RESOURCE);
    assert.equal(authUrl.searchParams.get('scope'), OAUTH_SCOPE);
    const hop = await authorizeRoute.GET(new Request(authUrl));
    assert.equal(hop.status, 303);
    const consentParams = new URL(hop.headers.get('location')!, ORIGIN).searchParams;
    const checked = await checkAuthorizeRequest(consentParams, ORIGIN);
    assert(checked.ok);
    assert.equal(checked.request.clientName, 'Туршилт Inspector');
    assert.equal(checked.request.redirectHost, '127.0.0.1:33418');
    assert(checked.request.loopback);
    const view = (await prepareConsent(orgUser, checked.request)) as { requestToken: string };
    const back = new URL((await decideConsent(orgUser, { request: view.requestToken, decision: 'allow' })).redirect);
    assert.equal(back.origin + back.pathname, LOOPBACK_CB);
    assert.equal(back.searchParams.get('state'), 'sdk-state-1');
    const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), { authProvider: provider, fetch: router });
    await transport.finishAuth(back.searchParams.get('code')!);
    assert.match(provider.saved?.access_token ?? '', /^htdat_/);
    assert.match(provider.saved?.refresh_token ?? '', /^htdrt_/);
    assert.equal(provider.saved?.token_type, 'Bearer');
    assert.equal(provider.saved?.scope, OAUTH_SCOPE);
    const client = new Client({ name: 'htd-oauth-test', version: '0.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(RESOURCE), { authProvider: provider, fetch: router }));
    const { tools } = await client.listTools();
    assert.equal(tools.length, 7);
    assert(tools.every((t) => t.annotations?.readOnlyHint === true));
    for (const name of PROTECTED) {
      const r = (await client.callTool({ name, arguments: {} })) as CallToolResult;
      assert(!r.isError && r.structuredContent, name);
      assertClean(name, r);
    }
    const info = (await client.callTool({ name: 'get_event_info', arguments: {} })) as CallToolResult;
    assert(!info.isError);
    await client.close();
    const audit = await db.select().from(s.osAudit).where(eq(s.osAudit.eventId, id));
    assert(audit.some((a) => a.action === 'mcp_oauth_authorized' && a.subject === provider.info!.client_id));
    assert(audit.some((a) => a.action === 'mcp_oauth_granted'));
    const [client_] = await db.select().from(s.osOauthClients).where(eq(s.osOauthClients.id, provider.info!.client_id));
    assert(client_.lastUsedAt && client_.expiresAt.getTime() > Date.now() + 20 * 86_400_000, 'used clients stay registered');
  });

  await check('tokens and codes are stored only as hashes', async () => {
    const t = await tokensFor();
    const dump = JSON.stringify([await db.select().from(s.osOauthTokens), await db.select().from(s.osOauthCodes), await db.select().from(s.osOauthGrants)]);
    assert(!dump.includes(t.access_token) && !dump.includes(t.refresh_token));
    assert(!/htdat_|htdrt_|htdac_|htdcs_/.test(dump));
    const [row] = await db.select().from(s.osOauthTokens).where(eq(s.osOauthTokens.hash, hashToken(t.access_token)));
    assert.equal(row.kind, 'access');
    assert(row.expiresAt.getTime() - Date.now() <= 3600_000 + 5000, 'access token lifetime ≤ 1 h');
  });

  await check('wrong PKCE verifier refused and the code is burned', async () => {
    const { code, verifier } = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    const wrong = await exchange(pub.client_id, code, pkce().verifier);
    assert.equal(wrong.status, 400);
    assert.equal((await wrong.json()).error, 'invalid_grant');
    const retry = await exchange(pub.client_id, code, verifier);
    assert.equal((await retry.json()).error, 'invalid_grant');
    const missing = await form('/api/mcp/oauth/token', { grant_type: 'authorization_code', client_id: pub.client_id, code });
    assert.equal((await missing.json()).error, 'invalid_request');
  });

  await check('code reuse refused and revokes the tokens issued from it', async () => {
    const { code, verifier } = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    const ok = await exchange(pub.client_id, code, verifier);
    assert.equal(ok.status, 200);
    const t = (await ok.json()) as Tokens;
    assert(await staffOk(t.access_token));
    const replay = await exchange(pub.client_id, code, verifier);
    assert.equal(replay.status, 400);
    assert.equal((await replay.json()).error, 'invalid_grant');
    assert(!(await staffOk(t.access_token)), 'access token revoked after code replay');
    assert.equal((await (await refreshWith(pub.client_id, t.refresh_token)).json()).error, 'invalid_grant');
    const audit = await db.select().from(s.osAudit).where(eq(s.osAudit.action, 'mcp_oauth_reuse_revoked'));
    assert(audit.some((a) => a.detail === 'code_reuse'));
  });

  await check('code bound to client, redirect URI, resource and lifetime', async () => {
    const a = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    assert.equal((await (await exchange(other.client_id, a.code, a.verifier)).json()).error, 'invalid_grant');
    const b = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    assert.equal((await (await exchange(pub.client_id, b.code, b.verifier, { redirect_uri: 'https://client.example/other' })).json()).error, 'invalid_grant');
    const c = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    assert.equal((await (await exchange(pub.client_id, c.code, c.verifier, { resource: ORIGIN + '/api/mcp' })).json()).error, 'invalid_target');
    const d = await authorize(orgUser, pub.client_id, 'https://client.example/cb');
    await db.update(s.osOauthCodes).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.osOauthCodes.codeHash, hashToken(d.code)));
    assert.equal((await (await exchange(pub.client_id, d.code, d.verifier)).json()).error, 'invalid_grant');
    const unsupported = await form('/api/mcp/oauth/token', { grant_type: 'password', client_id: pub.client_id });
    assert.equal((await unsupported.json()).error, 'unsupported_grant_type');
    const json = await router(ORIGIN + '/api/mcp/oauth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal((await json.json()).error, 'invalid_request');
    const dup = await router(ORIGIN + '/api/mcp/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code&code=a&code=b&client_id=' + pub.client_id,
    });
    assert.equal((await dup.json()).error, 'invalid_request');
  });

  await check('confidential client: Basic auth required and checked', async () => {
    const { verifier, challenge } = pkce();
    const checked = await checkAuthorizeRequest(authParams(conf.client_id, 'https://conf.example/cb', challenge), ORIGIN);
    assert(checked.ok);
    const view = (await prepareConsent(orgUser, checked.request)) as { requestToken: string };
    const code = new URL((await decideConsent(orgUser, { request: view.requestToken, decision: 'allow' })).redirect).searchParams.get('code')!;
    const params = { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: 'https://conf.example/cb' };
    const basic = (secret: string) => 'Basic ' + Buffer.from(`${conf.client_id}:${secret}`).toString('base64');
    const noAuth = await form('/api/mcp/oauth/token', { ...params, client_id: conf.client_id });
    assert.equal(noAuth.status, 401);
    assert.equal((await noAuth.json()).error, 'invalid_client');
    const wrong = await form('/api/mcp/oauth/token', params, { authorization: basic('htdcs_' + 'z'.repeat(43)) });
    assert.equal(wrong.status, 401);
    assert.match(wrong.headers.get('www-authenticate') ?? '', /^Basic/);
    const ok = await form('/api/mcp/oauth/token', params, { authorization: basic(conf.client_secret!) });
    assert.equal(ok.status, 200);
    assert(await staffOk(((await ok.json()) as Tokens).access_token));
    const pubWithSecret = await form('/api/mcp/oauth/token', { grant_type: 'refresh_token', client_id: pub.client_id, client_secret: 'x', refresh_token: 'htdrt_' + 'a'.repeat(43) });
    assert.equal(pubWithSecret.status, 401);
  });

  await check('expired access token refused (401 invalid_token)', async () => {
    const t = await tokensFor();
    assert(await staffOk(t.access_token));
    await db.update(s.osOauthTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.osOauthTokens.hash, hashToken(t.access_token)));
    const res = await rpc(RESOURCE, t.access_token);
    assert.equal(res.status, 401);
    assert.equal(extractWWWAuthenticateParams(res).error, 'invalid_token');
    assert.equal(extractWWWAuthenticateParams(res).resourceMetadataUrl?.toString(), PRM_URL);
  });

  await check('refresh rotation; reuse of a rotated refresh token revokes the whole family', async () => {
    const t1 = await tokensFor();
    const r2 = await refreshWith(pub.client_id, t1.refresh_token);
    assert.equal(r2.status, 200);
    const t2 = (await r2.json()) as Tokens;
    assert.notEqual(t2.refresh_token, t1.refresh_token);
    assert.notEqual(t2.access_token, t1.access_token);
    assert(await staffOk(t2.access_token));
    const t3 = (await (await refreshWith(pub.client_id, t2.refresh_token)).json()) as Tokens;
    assert(await staffOk(t3.access_token));
    assert.equal((await (await refreshWith(other.client_id, t3.refresh_token)).json()).error, 'invalid_grant', 'other client cannot use it');
    const reuse = await refreshWith(pub.client_id, t1.refresh_token);
    assert.equal(reuse.status, 400);
    assert.equal((await reuse.json()).error, 'invalid_grant');
    assert(!(await staffOk(t3.access_token)), 'newest access token revoked');
    assert(!(await staffOk(t2.access_token)));
    assert.equal((await (await refreshWith(pub.client_id, t3.refresh_token)).json()).error, 'invalid_grant', 'newest refresh token revoked');
    const [grant] = await db
      .select({ reason: s.osOauthGrants.revokeReason })
      .from(s.osOauthTokens)
      .innerJoin(s.osOauthGrants, eq(s.osOauthGrants.id, s.osOauthTokens.grantId))
      .where(eq(s.osOauthTokens.hash, hashToken(t1.refresh_token)));
    assert.equal(grant.reason, 'refresh_reuse');
  });

  await check('concurrent refresh with one token: one succeeds, the replay revokes the family', async () => {
    const t = await tokensFor();
    const results = await Promise.all([refreshWith(pub.client_id, t.refresh_token), refreshWith(pub.client_id, t.refresh_token)]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 400]);
    const winner = (await results.find((r) => r.status === 200)!.json()) as Tokens;
    assert(!(await staffOk(winner.access_token)), 'family revoked after concurrent replay');
  });

  await check('RFC 7009 revocation endpoint', async () => {
    const t = await tokensFor();
    const revoke = (token: string, client = pub.client_id, extra: Record<string, string> = {}) =>
      form('/api/mcp/oauth/revoke', { token, client_id: client, ...extra });
    assert.equal((await revoke(t.access_token, other.client_id)).status, 200, 'foreign token: 200, nothing revoked');
    assert(await staffOk(t.access_token));
    const res = await revoke(t.access_token, pub.client_id, { token_type_hint: 'access_token' });
    assert.equal(res.status, 200);
    assert(!(await staffOk(t.access_token)), 'access token revoked');
    const t2 = (await (await refreshWith(pub.client_id, t.refresh_token)).json()) as Tokens;
    assert(await staffOk(t2.access_token), 'refresh still works after access revocation');
    assert.equal((await revoke(t2.refresh_token)).status, 200);
    assert(!(await staffOk(t2.access_token)), 'refresh revocation ends the grant');
    assert.equal((await (await refreshWith(pub.client_id, t2.refresh_token)).json()).error, 'invalid_grant');
    assert.equal((await revoke('htdat_' + 'q'.repeat(43))).status, 200, 'unknown token: 200');
    assert.equal((await revoke('anything', 'htdc_' + 'B'.repeat(22))).status, 401, 'unknown client: 401');
    assert.equal((await form('/api/mcp/oauth/revoke', { client_id: pub.client_id })).status, 400);
  });

  await check('audience (RFC 8707): token for this resource refused on another origin and on the public endpoint', async () => {
    const t = await tokensFor();
    assert(await staffOk(t.access_token));
    const elsewhere = await rpc('http://127.0.0.1:3000/api/mcp/staff', t.access_token);
    assert.equal(elsewhere.status, 401);
    assert.equal(await verifyStaffCredential(t.access_token, 'http://127.0.0.1:3000/api/mcp/staff'), false);
    // The public endpoint never accepts OAuth tokens for staff tools (they are bound to /api/mcp/staff).
    const onPublic = await toolResult(await rpc(ORIGIN + '/api/mcp', t.access_token));
    assert.equal(onPublic.isError, true);
    assert.match(JSON.stringify(onPublic.content), /Authentication required/);
    assert.equal((await (await refreshWith(pub.client_id, t.refresh_token, { resource: 'https://other.example/api/mcp/staff' })).json()).error, 'invalid_target');
  });

  await check('role removal or TOTP reset after the grant: tool calls denied immediately, refresh refused', async () => {
    const t = await tokensFor();
    const connected = async () => {
      const [a, b] = InMemoryTransport.createLinkedPair();
      const server = createHtdMcpServer({ bearer: null, staff: () => verifyStaffCredential(t.access_token, RESOURCE) });
      await server.connect(b);
      const client = new Client({ name: 'htd-oauth-memory', version: '0.0.0' });
      await client.connect(a);
      return client;
    };
    const client = await connected();
    const call = async () => (await client.callTool({ name: 'get_operations_summary', arguments: {} })) as CallToolResult;
    assert(!(await call()).isError);
    await db.delete(s.scopedRoleGrants).where(and(eq(s.scopedRoleGrants.userId, organizer.id), eq(s.scopedRoleGrants.role, 'organizer')));
    const denied = await call();
    assert.equal(denied.isError, true, 'existing connection denied on the next call');
    assert.match(JSON.stringify(denied.content), /Authentication required/);
    assert.equal((await rpc(RESOURCE, t.access_token)).status, 401);
    assert.equal((await (await refreshWith(pub.client_id, t.refresh_token)).json()).error, 'invalid_grant');
    await db.insert(s.scopedRoleGrants).values({ userId: organizer.id, role: 'organizer', eventId: id });
    const t2 = await tokensFor();
    assert(await staffOk(t2.access_token));
    await db.update(s.users).set({ totpEnabledAt: new Date() }).where(eq(s.users.id, organizer.id));
    assert(!(await staffOk(t2.access_token)), 'TOTP re-enrolment invalidates the grant');
    assert.equal((await (await refreshWith(pub.client_id, t2.refresh_token)).json()).error, 'invalid_grant');
    await db.update(s.users).set({ totpEnabledAt: new Date(Date.now() - 86_400_000) }).where(eq(s.users.id, organizer.id));
    await db.update(s.users).set({ disabledAt: new Date() }).where(eq(s.users.id, organizer.id));
    const t3Denied = await verifyStaffCredential(t2.access_token, RESOURCE);
    assert.equal(t3Denied, false);
    await db.update(s.users).set({ disabledAt: null }).where(eq(s.users.id, organizer.id));
    await client.close();
  });

  await check('grant list and revoke (organizer tab API logic) + audit', async () => {
    const t = await tokensFor();
    const actor = await db.transaction((tx) => loadActor(tx, orgUser));
    const list = await db.transaction((tx) => listOAuthGrants(tx, actor));
    assert(list.length >= 3);
    const mine = list.find((g) => !g.revokedAt && g.expiresAt > new Date())!;
    assert(mine.clientName && mine.redirectHosts.length && mine.createdAt && mine.expiresAt);
    assert(!/hash|htdat_|htdrt_/.test(JSON.stringify(list)));
    const outsiderActor = await db.transaction((tx) => loadActor(tx, outsiderUser));
    await assert.rejects(db.transaction((tx) => listOAuthGrants(tx, outsiderActor)), { status: 403 });
    const [grantOfT] = await db
      .select({ id: s.osOauthTokens.grantId })
      .from(s.osOauthTokens)
      .where(eq(s.osOauthTokens.hash, hashToken(t.access_token)));
    await assert.rejects(db.transaction((tx) => revokeOAuthGrant(tx, outsiderActor, grantOfT.id)), { status: 404 });
    assert(await staffOk(t.access_token));
    await db.transaction((tx) => revokeOAuthGrant(tx, actor, grantOfT.id));
    assert(!(await staffOk(t.access_token)));
    await assert.rejects(db.transaction((tx) => revokeOAuthGrant(tx, actor, grantOfT.id)), { status: 404 });
    const audit = await db.select().from(s.osAudit).where(and(eq(s.osAudit.action, 'mcp_oauth_revoked'), eq(s.osAudit.subject, grantOfT.id)));
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actorId, organizer.id);
  });

  await check('existing htdmcp_ staff tokens keep working on /api/mcp and are accepted on /api/mcp/staff', async () => {
    const actor = await db.transaction((tx) => loadActor(tx, orgUser));
    const staffToken = await db.transaction((tx) => createMcpToken(tx, actor, { label: 'Туршилт', days: 1 }));
    const onPublic = await toolResult(await rpc(ORIGIN + '/api/mcp', staffToken.token));
    assert(!onPublic.isError && onPublic.structuredContent);
    assert(await staffOk(staffToken.token));
    assertClean('htdmcp on staff endpoint', await toolResult(await rpc(RESOURCE, staffToken.token, 'get_team_coverage_summary')));
  });

  await check('public endpoint unaffected: anonymous, 7 tools listed, public tools work, protected denied', async () => {
    const client = new Client({ name: 'htd-public', version: '0.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(ORIGIN + '/api/mcp'), { fetch: router }));
    const { tools } = await client.listTools();
    assert.equal(tools.length, 7);
    const info = (await client.callTool({ name: 'get_event_info', arguments: {} })) as CallToolResult;
    assert(!info.isError && info.structuredContent);
    assert.equal((info.structuredContent as { registration: { status: string } }).registration.status, 'closed');
    for (const name of PROTECTED) assert.equal(((await client.callTool({ name, arguments: {} })) as CallToolResult).isError, true);
    await client.close();
  });

  await check('client cap and expiry of unused registrations', async () => {
    const now = Date.now();
    const expiredId = 'htdc_' + 'E'.repeat(22);
    await db.insert(s.osOauthClients).values({ id: expiredId, name: 'Туршилт хуучин', redirectUris: ['https://old.example/cb'], expiresAt: new Date(now - 1000) });
    const { challenge } = pkce();
    const expired = await checkAuthorizeRequest(authParams(expiredId, 'https://old.example/cb', challenge), ORIGIN);
    assert(!expired.ok && 'error' in expired && expired.error === 'invalid_client', 'expired client refused');
    const n = (await db.select().from(s.osOauthClients)).filter((c) => c.expiresAt.getTime() > now).length;
    const filler = Array.from({ length: MAX_ACTIVE_CLIENTS - n }, (_, i) => ({
      id: 'htdc_' + ('F' + String(i).padStart(4, '0')).padEnd(22, 'f'),
      name: 'Туршилт дүүргэгч',
      redirectUris: ['https://fill.example/cb'],
      expiresAt: new Date(now + 3600_000),
    }));
    if (filler.length) await db.insert(s.osOauthClients).values(filler);
    const full = await register({ redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' });
    assert.equal(full.status, 429);
    assert.equal((await full.json()).error, 'temporarily_unavailable');
    await db.delete(s.osOauthClients).where(like(s.osOauthClients.id, 'htdc_F%'));
    assert.equal((await register({ redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' })).status, 201);
    assert.equal((await db.select().from(s.osOauthClients).where(eq(s.osOauthClients.id, expiredId))).length, 0, 'unused expired client pruned');
  });

  console.log(`\nOAuth tests passed: ${passed} checks, 0 failed`);
  process.exit(0);
}

main().catch((err) => {
  console.error('OAuth tests FAILED after', passed, 'passing checks');
  console.error(err);
  process.exit(1);
});
