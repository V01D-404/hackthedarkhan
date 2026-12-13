// OAuth 2.1 authorization for the staff MCP endpoint (MCP Authorization spec 2025-06-18 / 2025-11-25).
// Authorization code + PKCE (S256 only), RFC 9728 protected resource metadata, RFC 8414 server metadata,
// RFC 7591 dynamic client registration, RFC 8707 resource indicators, RFC 7009 revocation, RFC 9207 `iss`.
// Tokens are opaque random strings; only SHA-256 hashes are stored. Nothing here logs a token or code.
// Every token use re-checks the account and its current staff authority (see staffAuthority in ./auth).
import { createHash, timingSafeEqual } from 'node:crypto';
import { and, count, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { DARKHAN } from '@/lib/darkhan';
import { l, type L } from '@/lib/i18n/core';
import { hosted } from '../access-policy';
import { hashToken, newToken } from '../auth/password';
import type { SessionUser } from '../auth/session';
import { getDb, schema as s, type Tx } from '../db/client';
import { env } from '../env';
import { forbidden, HttpError, notFound } from '../http';
import type { Actor } from '../os-access';
import { withActor } from '../os-management';
import { portalHostAllowed, portalRoutingEnabled } from '../portal-hosts';
import { rateLimit } from '../rate-limit';
import { darkhanScope, MCP_TOKEN_PREFIX, mcpStaff, staffAuthority, verifyMcpToken } from './auth';

// ── constants ────────────────────────────────────────────────────────────────
export const OAUTH_SCOPE = 'htd.staff.read';
export const STAFF_PATH = '/api/mcp/staff';
export const PUBLIC_PATH = '/api/mcp';
export const CONSENT_PATH = '/oauth/authorize';
const ACCESS_TTL_S = 3600;
const GRANT_TTL_MS = 30 * 86_400_000;
const CODE_TTL_MS = 2 * 60_000;
const CONSENT_TTL_MS = 10 * 60_000;
const UNUSED_CLIENT_TTL_MS = 86_400_000;
export const MAX_ACTIVE_CLIENTS = 200;
const MAX_FORM_BYTES = 8 * 1024;

const ACCESS_PREFIX = 'htdat_';
const REFRESH_PREFIX = 'htdrt_';
const CODE_PREFIX = 'htdac_';
const SECRET_PREFIX = 'htdcs_';
const CLIENT_PREFIX = 'htdc_';
const ACCESS_FORMAT = /^htdat_[A-Za-z0-9_-]{43}$/;
const REFRESH_FORMAT = /^htdrt_[A-Za-z0-9_-]{43}$/;
const CODE_FORMAT = /^htdac_[A-Za-z0-9_-]{43}$/;
const SECRET_FORMAT = /^htdcs_[A-Za-z0-9_-]{43}$/;
const CLIENT_FORMAT = /^htdc_[A-Za-z0-9_-]{22}$/;
const REQUEST_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const CHALLENGE_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER_FORMAT = /^[A-Za-z0-9._~-]{43,128}$/;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// ── origin, endpoints, metadata ──────────────────────────────────────────────
const deploymentHosts = () => [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL];

/**
 * The public origin that issues and accepts tokens for this request. Portal hosts are fixed HTTPS names;
 * hosted single-host deployments use APP_URL; local development uses the request's own origin.
 */
export function serviceOrigin(input: { host?: string | null; url?: string; proto?: string | null }) {
  const host = (input.host ?? (input.url ? new URL(input.url).host : '')).toLowerCase();
  if (portalRoutingEnabled() && host && portalHostAllowed(host, deploymentHosts())) return 'https://' + host;
  if (hosted()) return new URL(env().APP_URL).origin;
  if (input.url) return new URL(input.url).origin;
  if (host) return (input.proto === 'https' ? 'https://' : 'http://') + host;
  return new URL(env().APP_URL).origin;
}
export const requestOrigin = (req: Request) => serviceOrigin({ host: req.headers.get('host'), url: req.url });

export function oauthEndpoints(origin: string) {
  return {
    issuer: origin,
    authorization: origin + '/api/mcp/oauth/authorize',
    token: origin + '/api/mcp/oauth/token',
    registration: origin + '/api/mcp/oauth/register',
    revocation: origin + '/api/mcp/oauth/revoke',
    resource: origin + STAFF_PATH,
    publicMcp: origin + PUBLIC_PATH,
    resourceMetadata: origin + '/.well-known/oauth-protected-resource' + STAFF_PATH,
  };
}

/** RFC 9728 Protected Resource Metadata for the staff MCP endpoint. */
export function protectedResourceMetadata(origin: string) {
  const e = oauthEndpoints(origin);
  return {
    resource: e.resource,
    authorization_servers: [e.issuer],
    scopes_supported: [OAUTH_SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'HACK THE DARKHAN 2027 staff MCP (read-only aggregates)',
    resource_documentation: origin + '/tutorials/mcp',
  };
}

/** RFC 8414 Authorization Server Metadata. */
export function authorizationServerMetadata(origin: string) {
  const e = oauthEndpoints(origin);
  const clientAuth = ['none', 'client_secret_post', 'client_secret_basic'];
  return {
    issuer: e.issuer,
    authorization_endpoint: e.authorization,
    token_endpoint: e.token,
    registration_endpoint: e.registration,
    revocation_endpoint: e.revocation,
    scopes_supported: [OAUTH_SCOPE],
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: clientAuth,
    revocation_endpoint_auth_methods_supported: clientAuth,
    code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: false,
    service_documentation: origin + '/tutorials/mcp',
  };
}

// ── HTTP helpers (no cookies on these endpoints, so CORS is open and there is no CSRF surface) ──
export class OAuthError extends Error {
  constructor(
    public error: string,
    public description: string,
    public status = 400,
    public headers: Record<string, string> = {},
  ) {
    super(error);
  }
}
const fail = (error: string, description: string, status = 400, headers: Record<string, string> = {}) =>
  new OAuthError(error, description, status, headers);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version',
  'access-control-max-age': '600',
};

export function oauthJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', pragma: 'no-cache', ...CORS, ...headers },
  });
}
export const oauthPreflight = () => new Response(null, { status: 204, headers: { ...CORS, 'cache-control': 'no-store' } });

/** Wraps an OAuth endpoint: RFC 6749 §5.2 error bodies, 429 on rate limits, generic 500 without details. */
export function oauthEndpoint(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      return await fn(req);
    } catch (err) {
      if (err instanceof OAuthError) {
        return oauthJson({ error: err.error, error_description: err.description }, err.status, err.headers);
      }
      if (err instanceof HttpError && err.status === 429) {
        return oauthJson({ error: 'temporarily_unavailable', error_description: 'Too many requests. Try again later.' }, 429, { 'retry-after': '60' });
      }
      console.error('[oauth] request failed', { requestId: crypto.randomUUID(), method: req.method });
      return oauthJson({ error: 'server_error', error_description: 'Server error.' }, 500);
    }
  };
}

/** application/x-www-form-urlencoded body, size-limited; repeated parameters are refused (RFC 6749 §3.1). */
export async function readForm(req: Request) {
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/x-www-form-urlencoded')) {
    throw fail('invalid_request', 'Use application/x-www-form-urlencoded.');
  }
  const text = await req.text();
  if (text.length > MAX_FORM_BYTES) throw fail('invalid_request', 'Request too large.');
  const params = new URLSearchParams(text);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) throw fail('invalid_request', 'Repeated parameter: ' + key.slice(0, 40));
    seen.add(key);
  }
  return params;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest();
/** Constant-time string comparison (fixed-length digests, so length does not leak either). */
export const safeEqual = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b));
const pkceChallenge = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

// ── redirect URIs ────────────────────────────────────────────────────────────
/** https anywhere, or http only on a loopback host (RFC 8252 §7.3). No fragments, credentials or other schemes. */
export function redirectUriAllowed(raw: string) {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 500 || /[\s\u0000-\u001f\u007f]/.test(raw)) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hash || raw.includes('#') || url.username || url.password || !url.hostname) return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && LOOPBACK.has(url.hostname);
}

/** Exact match, except that loopback redirect URIs may use any port (RFC 8252 §7.3). */
export function redirectMatches(registered: readonly string[], candidate: string) {
  if (registered.includes(candidate)) return true;
  if (!redirectUriAllowed(candidate)) return false;
  const c = new URL(candidate);
  if (c.protocol !== 'http:' || !LOOPBACK.has(c.hostname)) return false;
  return registered.some((r) => {
    const u = new URL(r);
    return u.protocol === 'http:' && u.hostname === c.hostname && u.pathname === c.pathname && u.search === c.search;
  });
}

function withParams(base: string, params: Record<string, string | null | undefined>) {
  const url = new URL(base);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, v);
  return url.toString();
}

// ── dynamic client registration (RFC 7591) ───────────────────────────────────
const registrationInput = z.looseObject({
  redirect_uris: z.array(z.string()).min(1).max(5),
  token_endpoint_auth_method: z.string().optional(),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
  client_name: z.string().optional(),
  scope: z.string().optional(),
});

/** Client names are self-asserted: strip control/bidi characters and cap the length. */
export function cleanClientName(raw: unknown) {
  const name = typeof raw === 'string'
    ? raw.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';
  return name || 'MCP client';
}

function scopeAllowed(scope: string | null | undefined) {
  if (scope == null || scope.trim() === '') return true;
  return scope.trim().split(/\s+/).every((v) => v === OAUTH_SCOPE);
}

export async function registerClient(raw: unknown) {
  const parsed = registrationInput.safeParse(raw);
  if (!parsed.success) {
    const uris = (raw as { redirect_uris?: unknown } | null)?.redirect_uris;
    if (!Array.isArray(uris) || uris.length === 0 || uris.length > 5) throw fail('invalid_redirect_uri', 'Provide 1 to 5 redirect_uris.');
    throw fail('invalid_client_metadata', 'Invalid client metadata.');
  }
  const input = parsed.data;
  if (!input.redirect_uris.every(redirectUriAllowed)) {
    throw fail('invalid_redirect_uri', 'Redirect URIs must use https, or http on localhost/127.0.0.1/[::1], without fragments.');
  }
  // RFC 7591 §2: the default method is client_secret_basic.
  const method = input.token_endpoint_auth_method ?? 'client_secret_basic';
  if (method !== 'none' && method !== 'client_secret_post' && method !== 'client_secret_basic') {
    throw fail('invalid_client_metadata', 'Supported token_endpoint_auth_method: none, client_secret_post, client_secret_basic.');
  }
  if (input.grant_types && !input.grant_types.every((g) => g === 'authorization_code' || g === 'refresh_token')) {
    throw fail('invalid_client_metadata', 'Supported grant_types: authorization_code, refresh_token.');
  }
  if (input.response_types && !input.response_types.every((r) => r === 'code')) {
    throw fail('invalid_client_metadata', 'Supported response_types: code.');
  }
  if (!scopeAllowed(input.scope)) throw fail('invalid_client_metadata', 'Supported scope: ' + OAUTH_SCOPE);
  const name = cleanClientName(input.client_name);
  const clientId = CLIENT_PREFIX + newToken(16);
  const secret = method === 'none' ? null : SECRET_PREFIX + newToken(32);
  const now = new Date();
  const db = await getDb();
  await db.transaction(async (tx) => {
    // Serialise registrations so the cap holds under concurrency.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('htd_oauth_clients'))`);
    // Never-used registrations expire after a day; remove them (codes cascade). Used clients stay with their grants.
    await tx.execute(sql`delete from os_oauth_clients c where c.expires_at < ${now} and c.last_used_at is null
      and not exists (select 1 from os_oauth_grants g where g.client_id = c.id)`);
    const [active] = await tx.select({ n: count() }).from(s.osOauthClients).where(gt(s.osOauthClients.expiresAt, now));
    if (active.n >= MAX_ACTIVE_CLIENTS) throw fail('temporarily_unavailable', 'Client registration limit reached. Try again later.', 429);
    await tx.insert(s.osOauthClients).values({
      id: clientId,
      name,
      redirectUris: input.redirect_uris,
      authMethod: method,
      secretHash: secret ? hashToken(secret) : null,
      expiresAt: new Date(now.getTime() + UNUSED_CLIENT_TTL_MS),
    });
  });
  return {
    client_id: clientId,
    client_id_issued_at: Math.floor(now.getTime() / 1000),
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_name: name,
    redirect_uris: input.redirect_uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: method,
    scope: OAUTH_SCOPE,
  };
}

// ── authorization request ────────────────────────────────────────────────────
export type AuthorizeRequest = {
  clientId: string;
  clientName: string;
  redirectUri: string;
  redirectHost: string;
  loopback: boolean;
  state: string | null;
  codeChallenge: string;
  scope: string;
  resource: string;
  issuer: string;
};
export type AuthorizeCheck =
  | { ok: true; request: AuthorizeRequest }
  | { ok: false; redirect: string }
  | { ok: false; error: string; message: L };

const activeClient = async (tx: Tx, clientId: string, now = new Date()) => {
  if (!CLIENT_FORMAT.test(clientId)) return null;
  const [client] = await tx.select().from(s.osOauthClients).where(and(eq(s.osOauthClients.id, clientId), gt(s.osOauthClients.expiresAt, now)));
  return client ?? null;
};

/**
 * Validates an authorization request (RFC 6749 §4.1.1 + PKCE + RFC 8707). Unknown clients and unregistered
 * redirect URIs are shown to the user and never redirected (§4.1.2.1); every other error goes back to the client.
 */
export async function checkAuthorizeRequest(params: URLSearchParams, origin: string): Promise<AuthorizeCheck> {
  const one = (k: string) => {
    const all = params.getAll(k);
    return all.length === 1 ? all[0] : all.length === 0 ? null : undefined;
  };
  const clientId = one('client_id');
  const db = await getDb();
  const client = clientId ? await db.transaction((tx) => activeClient(tx, clientId)) : null;
  if (!client) {
    return { ok: false, error: 'invalid_client', message: l('Холбогдох програм бүртгэлгүй эсвэл хугацаа нь дууссан. Програмаасаа дахин холбогдоно уу.', 'Unknown or expired client. Reconnect from your MCP client.') };
  }
  const requested = one('redirect_uri');
  const redirectUri = requested === null && client.redirectUris.length === 1 ? client.redirectUris[0] : requested;
  if (!redirectUri || !redirectMatches(client.redirectUris, redirectUri)) {
    return { ok: false, error: 'invalid_redirect_uri', message: l('Буцах хаяг бүртгэлтэй хаягтай таарахгүй байна.', 'The redirect URI does not match a registered redirect URI.') };
  }
  const state = one('state');
  const echo = typeof state === 'string' && state.length <= 500 ? state : null;
  const back = (error: string, description: string): AuthorizeCheck => ({
    ok: false,
    redirect: withParams(redirectUri, { error, error_description: description, state: echo, iss: origin }),
  });
  for (const k of ['response_type', 'client_id', 'redirect_uri', 'state', 'scope', 'code_challenge', 'code_challenge_method']) {
    if (one(k) === undefined) return back('invalid_request', 'Repeated parameter: ' + k);
  }
  if (state != null && echo == null) return back('invalid_request', 'state is too long.');
  if (one('request') != null || one('request_uri') != null) return back('request_not_supported', 'Request objects are not supported.');
  if (one('response_type') !== 'code') return back('unsupported_response_type', 'Only response_type=code is supported.');
  const challenge = one('code_challenge');
  if (!challenge || !CHALLENGE_FORMAT.test(challenge)) return back('invalid_request', 'A PKCE code_challenge (S256) is required.');
  if (one('code_challenge_method') !== 'S256') return back('invalid_request', 'code_challenge_method must be S256.');
  if (!scopeAllowed(one('scope'))) return back('invalid_scope', 'Supported scope: ' + OAUTH_SCOPE);
  const resource = origin + STAFF_PATH;
  const resources = params.getAll('resource');
  if (resources.length > 1 || (resources.length === 1 && resources[0].replace(/\/$/, '') !== resource)) {
    return back('invalid_target', 'resource must be ' + resource);
  }
  const target = new URL(redirectUri);
  return {
    ok: true,
    request: {
      clientId: client.id,
      clientName: client.name,
      redirectUri,
      redirectHost: target.host,
      loopback: target.protocol === 'http:',
      state: echo,
      codeChallenge: challenge,
      scope: OAUTH_SCOPE,
      resource,
      issuer: origin,
    },
  };
}

// ── consent ──────────────────────────────────────────────────────────────────
export type ConsentView =
  | { status: 'ready'; requestToken: string; expiresAt: string }
  | { status: 'verify' | 'mfa' | 'forbidden'; denyUrl: string };

const denyUrl = (r: Pick<AuthorizeRequest, 'redirectUri' | 'state' | 'issuer'>) =>
  withParams(r.redirectUri, { error: 'access_denied', error_description: 'The user or the server denied the request.', state: r.state, iss: r.issuer });

/**
 * Prepares the consent screen. Requires a verified address, a TOTP-verified session and current staff authority.
 * Creates a single-use consent request bound to the user and this session (CSRF token for the decision).
 */
export async function prepareConsent(user: SessionUser, request: AuthorizeRequest): Promise<ConsentView> {
  if (!user.emailVerified) return { status: 'verify', denyUrl: denyUrl(request) };
  if (!user.mfa.passed || !user.sessionId) return { status: 'mfa', denyUrl: denyUrl(request) };
  await rateLimit('oauth-consent:' + user.id, 30, 600);
  const requestToken = newToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CONSENT_TTL_MS);
  const allowed = await withActor(user, async (tx, actor) => {
    if (!mcpStaff(actor, await darkhanScope(tx))) return false;
    // Expired consent requests and codes carry no value after a day; keep the table small.
    await tx.delete(s.osOauthCodes).where(lt(s.osOauthCodes.expiresAt, new Date(now.getTime() - 86_400_000)));
    await tx.insert(s.osOauthCodes).values({
      clientId: request.clientId,
      userId: user.id,
      sessionId: user.sessionId!,
      requestHash: hashToken(requestToken),
      redirectUri: request.redirectUri,
      state: request.state,
      codeChallenge: request.codeChallenge,
      scope: request.scope,
      resource: request.resource,
      expiresAt,
    });
    return true;
  });
  if (!allowed) return { status: 'forbidden', denyUrl: denyUrl(request) };
  return { status: 'ready', requestToken, expiresAt: expiresAt.toISOString() };
}

export const decisionInput = z.object({ request: z.string().regex(REQUEST_FORMAT), decision: z.enum(['allow', 'deny']) }).strict();

const consentExpired = () =>
  new HttpError(400, l('Зөвшөөрлийн хүсэлтийн хугацаа дууссан. MCP програмаасаа дахин холбогдоно уу.', 'This consent request has expired. Reconnect from your MCP client.'), 'consent_expired');

/** Allow/Deny. Only the session that saw the consent screen can decide, once, before it expires. */
export async function decideConsent(user: SessionUser, input: z.infer<typeof decisionInput>): Promise<{ redirect: string }> {
  if (!user.emailVerified || !user.mfa.passed || !user.sessionId) throw forbidden();
  return withActor(user, async (tx, actor) => {
    const now = new Date();
    const [row] = await tx
      .select()
      .from(s.osOauthCodes)
      .where(and(eq(s.osOauthCodes.requestHash, hashToken(input.request)), eq(s.osOauthCodes.userId, user.id), eq(s.osOauthCodes.sessionId, user.sessionId!)))
      .for('update');
    if (!row || row.decidedAt || row.expiresAt <= now) throw consentExpired();
    const issuer = new URL(row.resource).origin;
    if (input.decision === 'deny') {
      await tx.update(s.osOauthCodes).set({ decidedAt: now }).where(eq(s.osOauthCodes.id, row.id));
      return { redirect: denyUrl({ redirectUri: row.redirectUri, state: row.state, issuer }) };
    }
    const client = await activeClient(tx, row.clientId, now);
    if (!client) throw consentExpired();
    const scope = await darkhanScope(tx);
    if (!mcpStaff(actor, scope)) throw forbidden();
    const code = CODE_PREFIX + newToken(32);
    await tx
      .update(s.osOauthCodes)
      .set({ decidedAt: now, codeHash: hashToken(code), expiresAt: new Date(now.getTime() + CODE_TTL_MS) })
      .where(eq(s.osOauthCodes.id, row.id));
    await tx.insert(s.osAudit).values({
      ...scope,
      actorId: actor.id,
      action: 'mcp_oauth_authorized',
      subject: client.id,
      detail: new URL(row.redirectUri).host.slice(0, 200),
    });
    return { redirect: withParams(row.redirectUri, { code, state: row.state, iss: issuer }) };
  });
}

// ── token endpoint ───────────────────────────────────────────────────────────
type Client = typeof s.osOauthClients.$inferSelect;

/** RFC 6749 §2.3: public clients send client_id; confidential clients use HTTP Basic or client_secret_post. */
async function authenticateClient(tx: Tx, req: Request, params: URLSearchParams): Promise<Client> {
  const header = req.headers.get('authorization');
  let id = params.get('client_id');
  let secret = params.get('client_secret');
  let basic = false;
  if (header && /^Basic /i.test(header)) {
    if (secret != null) throw fail('invalid_request', 'Use one client authentication method.');
    let decoded = '';
    try {
      decoded = Buffer.from(header.slice(6).trim(), 'base64').toString('utf8');
    } catch {
      /* invalid */
    }
    const at = decoded.indexOf(':');
    if (at < 0) throw fail('invalid_client', 'Client authentication failed.', 401, { 'www-authenticate': 'Basic realm="htd"' });
    try {
      const basicId = decodeURIComponent(decoded.slice(0, at));
      if (id != null && id !== basicId) throw new Error('mismatch');
      id = basicId;
      secret = decodeURIComponent(decoded.slice(at + 1));
    } catch {
      throw fail('invalid_client', 'Client authentication failed.', 401, { 'www-authenticate': 'Basic realm="htd"' });
    }
    basic = true;
  }
  const refuse = () => fail('invalid_client', 'Client authentication failed.', 401, basic ? { 'www-authenticate': 'Basic realm="htd"' } : {});
  if (!id) throw refuse();
  const client = await activeClient(tx, id);
  if (!client) throw refuse();
  if (client.authMethod === 'none') {
    if (secret != null) throw refuse();
    return client;
  }
  if (!secret || !SECRET_FORMAT.test(secret) || !client.secretHash || !safeEqual(hashToken(secret), client.secretHash)) throw refuse();
  return client;
}

type Outcome = { ok: true; body: Record<string, unknown> } | { ok: false; err: OAuthError };
const no = (error: string, description: string): Outcome => ({ ok: false, err: fail(error, description) });

async function accountOf(tx: Tx, userId: string) {
  const [u] = await tx
    .select({ id: s.users.id, email: s.users.email, verified: s.users.emailVerifiedAt, disabled: s.users.disabledAt, totp: s.users.totpEnabledAt })
    .from(s.users)
    .where(eq(s.users.id, userId));
  return u ?? null;
}

async function issueTokens(tx: Tx, grant: { id: string; expiresAt: Date; clientId: string }, now: Date) {
  const access = ACCESS_PREFIX + newToken(32);
  const refresh = REFRESH_PREFIX + newToken(32);
  const accessExpires = new Date(Math.min(now.getTime() + ACCESS_TTL_S * 1000, grant.expiresAt.getTime()));
  await tx.insert(s.osOauthTokens).values([
    { grantId: grant.id, kind: 'access', hash: hashToken(access), expiresAt: accessExpires },
    { grantId: grant.id, kind: 'refresh', hash: hashToken(refresh), expiresAt: grant.expiresAt },
  ]);
  await tx
    .update(s.osOauthClients)
    .set({ lastUsedAt: now, expiresAt: sql`greatest(${s.osOauthClients.expiresAt}, ${grant.expiresAt})` })
    .where(eq(s.osOauthClients.id, grant.clientId));
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: Math.max(1, Math.floor((accessExpires.getTime() - now.getTime()) / 1000)),
    refresh_token: refresh,
    scope: OAUTH_SCOPE,
  };
}

async function revokeGrant(tx: Tx, grantId: string, reason: 'user' | 'client' | 'refresh_reuse' | 'code_reuse', now: Date) {
  const [grant] = await tx
    .update(s.osOauthGrants)
    .set({ revokedAt: now, revokeReason: reason })
    .where(and(eq(s.osOauthGrants.id, grantId), isNull(s.osOauthGrants.revokedAt)))
    .returning();
  await tx.update(s.osOauthTokens).set({ revokedAt: now }).where(and(eq(s.osOauthTokens.grantId, grantId), isNull(s.osOauthTokens.revokedAt)));
  if (grant) {
    const scope = await darkhanScope(tx);
    const action = reason === 'user' || reason === 'client' ? 'mcp_oauth_revoked' : 'mcp_oauth_reuse_revoked';
    await tx.insert(s.osAudit).values({ ...scope, actorId: reason === 'user' ? grant.userId : null, action, subject: grant.id, detail: reason });
  }
  return grant ?? null;
}

const resourceMismatch = (param: string | null, bound: string) => param != null && param.replace(/\/$/, '') !== bound;

async function exchangeCode(tx: Tx, client: Client, params: URLSearchParams, now: Date): Promise<Outcome> {
  const code = params.get('code');
  const verifier = params.get('code_verifier');
  if (!code) return no('invalid_request', 'code is required.');
  if (!verifier) return no('invalid_request', 'code_verifier is required.');
  if (!CODE_FORMAT.test(code)) return no('invalid_grant', 'Invalid authorization code.');
  const [row] = await tx.select().from(s.osOauthCodes).where(eq(s.osOauthCodes.codeHash, hashToken(code))).for('update');
  if (!row) return no('invalid_grant', 'Invalid authorization code.');
  if (row.usedAt) {
    // RFC 6749 §4.1.2: a replayed code revokes everything issued from it.
    if (row.grantId) await revokeGrant(tx, row.grantId, 'code_reuse', now);
    return no('invalid_grant', 'Authorization code already used.');
  }
  // Single use regardless of outcome: a wrong verifier burns the code.
  await tx.update(s.osOauthCodes).set({ usedAt: now }).where(eq(s.osOauthCodes.id, row.id));
  if (row.expiresAt <= now || !row.decidedAt) return no('invalid_grant', 'Authorization code expired.');
  if (row.clientId !== client.id) return no('invalid_grant', 'Authorization code was issued to another client.');
  const redirectUri = params.get('redirect_uri');
  if (redirectUri != null && redirectUri !== row.redirectUri) return no('invalid_grant', 'redirect_uri does not match.');
  if (!VERIFIER_FORMAT.test(verifier) || !safeEqual(pkceChallenge(verifier), row.codeChallenge)) {
    return no('invalid_grant', 'PKCE verification failed.');
  }
  if (resourceMismatch(params.get('resource'), row.resource)) return no('invalid_target', 'resource does not match the authorization.');
  const account = await accountOf(tx, row.userId);
  if (!account || !(await staffAuthority(tx, account, row.createdAt))) return no('invalid_grant', 'The account is no longer authorised.');
  const [grant] = await tx
    .insert(s.osOauthGrants)
    .values({ eventId: DARKHAN, clientId: client.id, userId: row.userId, scope: row.scope, resource: row.resource, expiresAt: new Date(now.getTime() + GRANT_TTL_MS), lastUsedAt: now })
    .returning();
  await tx.update(s.osOauthCodes).set({ grantId: grant.id }).where(eq(s.osOauthCodes.id, row.id));
  const scope = await darkhanScope(tx);
  await tx.insert(s.osAudit).values({ ...scope, actorId: row.userId, action: 'mcp_oauth_granted', subject: grant.id, detail: client.id });
  return { ok: true, body: await issueTokens(tx, grant, now) };
}

async function refresh(tx: Tx, client: Client, params: URLSearchParams, now: Date): Promise<Outcome> {
  const raw = params.get('refresh_token');
  if (!raw) return no('invalid_request', 'refresh_token is required.');
  if (!REFRESH_FORMAT.test(raw)) return no('invalid_grant', 'Invalid refresh token.');
  const [row] = await tx
    .select({ token: s.osOauthTokens, grant: s.osOauthGrants })
    .from(s.osOauthTokens)
    .innerJoin(s.osOauthGrants, eq(s.osOauthGrants.id, s.osOauthTokens.grantId))
    .where(and(eq(s.osOauthTokens.hash, hashToken(raw)), eq(s.osOauthTokens.kind, 'refresh')))
    .for('update');
  if (!row || row.grant.clientId !== client.id) return no('invalid_grant', 'Invalid refresh token.');
  if (row.grant.revokedAt || row.token.revokedAt) return no('invalid_grant', 'Refresh token revoked.');
  if (row.token.usedAt) {
    // Rotation reuse: the family may be stolen. Revoke the whole grant.
    await revokeGrant(tx, row.grant.id, 'refresh_reuse', now);
    return no('invalid_grant', 'Refresh token already used; the connection was revoked.');
  }
  if (row.token.expiresAt <= now || row.grant.expiresAt <= now) return no('invalid_grant', 'Refresh token expired.');
  if (resourceMismatch(params.get('resource'), row.grant.resource)) return no('invalid_target', 'resource does not match the grant.');
  if (!scopeAllowed(params.get('scope'))) return no('invalid_scope', 'Scope exceeds the grant.');
  const account = await accountOf(tx, row.grant.userId);
  if (!account || !(await staffAuthority(tx, account, row.grant.createdAt))) return no('invalid_grant', 'The account is no longer authorised.');
  await tx.update(s.osOauthTokens).set({ usedAt: now }).where(eq(s.osOauthTokens.id, row.token.id));
  // Expired access tokens are useless; refresh tokens stay until the grant ends for reuse detection.
  await tx.delete(s.osOauthTokens).where(and(eq(s.osOauthTokens.grantId, row.grant.id), eq(s.osOauthTokens.kind, 'access'), lt(s.osOauthTokens.expiresAt, now)));
  await tx.update(s.osOauthGrants).set({ lastUsedAt: now }).where(eq(s.osOauthGrants.id, row.grant.id));
  return { ok: true, body: await issueTokens(tx, row.grant, now) };
}

export async function tokenRequest(req: Request, ip: string) {
  await rateLimit('oauth-token:' + ip, 60, 60);
  const params = await readForm(req);
  const grantType = params.get('grant_type');
  if (grantType !== 'authorization_code' && grantType !== 'refresh_token') {
    throw fail(grantType ? 'unsupported_grant_type' : 'invalid_request', 'Supported grant_type: authorization_code, refresh_token.');
  }
  const db = await getDb();
  const now = new Date();
  // The transaction commits revocations triggered by reuse detection even though the response is an error.
  const outcome = await db.transaction(async (tx) => {
    const client = await authenticateClient(tx, req, params);
    return grantType === 'authorization_code' ? exchangeCode(tx, client, params, now) : refresh(tx, client, params, now);
  });
  if (!outcome.ok) throw outcome.err;
  return oauthJson(outcome.body);
}

/** RFC 7009. Unknown or foreign tokens still get 200; a refresh token revokes its whole grant. */
export async function revocationRequest(req: Request, ip: string) {
  await rateLimit('oauth-revoke:' + ip, 30, 60);
  const params = await readForm(req);
  const token = params.get('token');
  if (!token) throw fail('invalid_request', 'token is required.');
  const db = await getDb();
  await db.transaction(async (tx) => {
    const client = await authenticateClient(tx, req, params);
    if (!ACCESS_FORMAT.test(token) && !REFRESH_FORMAT.test(token)) return;
    const [row] = await tx
      .select({ token: s.osOauthTokens, clientId: s.osOauthGrants.clientId })
      .from(s.osOauthTokens)
      .innerJoin(s.osOauthGrants, eq(s.osOauthGrants.id, s.osOauthTokens.grantId))
      .where(eq(s.osOauthTokens.hash, hashToken(token)))
      .for('update');
    if (!row || row.clientId !== client.id) return;
    const now = new Date();
    if (row.token.kind === 'refresh') await revokeGrant(tx, row.token.grantId, 'client', now);
    else await tx.update(s.osOauthTokens).set({ revokedAt: now }).where(and(eq(s.osOauthTokens.id, row.token.id), isNull(s.osOauthTokens.revokedAt)));
  });
  return oauthJson({});
}

// ── resource server ──────────────────────────────────────────────────────────
/**
 * Verifies an OAuth access token for `resource` (RFC 8707 audience). Returns the user of a currently
 * authorised staff member, or null: unknown/expired/revoked token, revoked/expired grant, other audience,
 * disabled/unverified account, TOTP re-enrolled since the grant, or no current organizer/admin authority.
 */
export async function verifyAccessToken(raw: string | null, resource: string): Promise<{ userId: string; grantId: string } | null> {
  if (!raw || !ACCESS_FORMAT.test(raw)) return null;
  const db = await getDb();
  const now = new Date();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ grant: s.osOauthGrants })
      .from(s.osOauthTokens)
      .innerJoin(s.osOauthGrants, eq(s.osOauthGrants.id, s.osOauthTokens.grantId))
      .where(
        and(
          eq(s.osOauthTokens.hash, hashToken(raw)),
          eq(s.osOauthTokens.kind, 'access'),
          isNull(s.osOauthTokens.revokedAt),
          gt(s.osOauthTokens.expiresAt, now),
          isNull(s.osOauthGrants.revokedAt),
          gt(s.osOauthGrants.expiresAt, now),
        ),
      );
    if (!row || row.grant.eventId !== DARKHAN || !safeEqual(row.grant.resource, resource)) return null;
    const account = await accountOf(tx, row.grant.userId);
    if (!account || !(await staffAuthority(tx, account, row.grant.createdAt))) return null;
    if (!row.grant.lastUsedAt || now.getTime() - row.grant.lastUsedAt.getTime() > 60_000) {
      await tx.update(s.osOauthGrants).set({ lastUsedAt: now }).where(eq(s.osOauthGrants.id, row.grant.id));
    }
    return { userId: row.grant.userId, grantId: row.grant.id };
  });
}

/** The raw bearer credential: null when absent, '' when the header is not a single Bearer token68 value. */
export function bearerCredential(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (header == null) return null;
  const match = /^Bearer[ ]+([A-Za-z0-9._~+/-]+=*)\s*$/i.exec(header);
  return match ? match[1] : '';
}

/** Staff endpoint credential: an OAuth access token bound to `resource`, or an existing `htdmcp_` staff token. */
export async function verifyStaffCredential(raw: string | null, resource: string) {
  if (!raw) return false;
  if (raw.startsWith(MCP_TOKEN_PREFIX)) return !!(await verifyMcpToken(raw));
  return !!(await verifyAccessToken(raw, resource));
}

/** RFC 6750 §3 / RFC 9728 §5.1 challenge pointing the client at the protected resource metadata. */
export function unauthorizedChallenge(origin: string, error?: 'invalid_token') {
  const e = oauthEndpoints(origin);
  const params = [`resource_metadata="${e.resourceMetadata}"`, `scope="${OAUTH_SCOPE}"`];
  if (error) params.push(`error="${error}"`, 'error_description="The access token is missing, invalid, expired or no longer authorised."');
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized: sign in with OAuth or use a staff token.' }, id: null }),
    {
      status: 401,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'www-authenticate': 'Bearer ' + params.join(', '),
        'access-control-expose-headers': 'www-authenticate',
      },
    },
  );
}

// ── grant management (organizer «AI холболт (MCP)» tab) ─────────────────────
export async function listOAuthGrants(tx: Tx, actor: Actor) {
  if (!mcpStaff(actor, await darkhanScope(tx))) throw forbidden();
  const active = and(isNull(s.osOauthGrants.revokedAt), gt(s.osOauthGrants.expiresAt, new Date()))!;
  const rows = await tx
    .select({
      id: s.osOauthGrants.id,
      clientName: s.osOauthClients.name,
      redirectUris: s.osOauthClients.redirectUris,
      scope: s.osOauthGrants.scope,
      createdAt: s.osOauthGrants.createdAt,
      lastUsedAt: s.osOauthGrants.lastUsedAt,
      expiresAt: s.osOauthGrants.expiresAt,
      revokedAt: s.osOauthGrants.revokedAt,
      revokeReason: s.osOauthGrants.revokeReason,
    })
    .from(s.osOauthGrants)
    .innerJoin(s.osOauthClients, eq(s.osOauthClients.id, s.osOauthGrants.clientId))
    .where(and(eq(s.osOauthGrants.userId, actor.id), eq(s.osOauthGrants.eventId, DARKHAN)))
    .orderBy(desc(active), desc(s.osOauthGrants.createdAt))
    .limit(50);
  return rows.map(({ redirectUris, ...g }) => ({ ...g, redirectHosts: [...new Set(redirectUris.map((u) => new URL(u).host))] }));
}

export const grantRevokeInput = z.object({ id: z.string().uuid() }).strict();

/** Revoking needs only the caller's own MFA session, so a former staff member can still cut a connection. */
export async function revokeOAuthGrant(tx: Tx, actor: Actor, id: string) {
  if (!actor.mfa) throw forbidden();
  const [own] = await tx
    .select({ id: s.osOauthGrants.id })
    .from(s.osOauthGrants)
    .where(and(eq(s.osOauthGrants.id, id), eq(s.osOauthGrants.userId, actor.id), isNull(s.osOauthGrants.revokedAt)))
    .for('update');
  if (!own) throw notFound();
  await revokeGrant(tx, own.id, 'user', new Date());
  return { id: own.id };
}
