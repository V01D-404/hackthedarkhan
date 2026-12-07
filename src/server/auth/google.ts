// Google Sign-In: OAuth 2.0 authorization-code flow with PKCE, state and nonce (OpenID Connect).
// No client-side SDK and no third-party script: the browser is redirected to Google and back.
// The ID token is read from Google's token endpoint over TLS (direct server-to-server response),
// then its issuer, audience, expiry, nonce and email_verified claims are checked.
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { safeReturnPath } from '@/lib/safe-return';
import { l } from '@/lib/i18n/core';
import { assertAccountCreation } from '../access-policy';
import { audit } from '../audit';
import { EVENT_ID, getDb, schema } from '../db/client';
import { env } from '../env';
import { LOGIN_HOST, portalRoutingEnabled } from '../portal-hosts';
import { hashPassword, newToken } from './password';
import { createSession, destroyAllSessions } from './session';

const flowCookie = (host?: string | null) => portalRoutingEnabled() && host?.toLowerCase() === LOGIN_HOST
  ? { name: '__Host-htd_oauth', path: '/', secure: true }
  : { name: 'htd_oauth', path: '/api/auth', secure: env().APP_URL.startsWith('https://') };
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export const googleEnabled = () => !!(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);
export const googleOrigin = (host?: string | null) => portalRoutingEnabled() && host?.toLowerCase() === LOGIN_HOST
  ? 'https://' + LOGIN_HOST
  : env().APP_URL;
const googleRedirectUri = (host?: string | null) => googleOrigin(host) + '/api/auth/google-callback';

/** Starts the flow: remembers state / nonce / PKCE verifier in a short-lived HTTP-only cookie and returns Google's URL. */
export async function googleStart(next: string | null, host?: string | null): Promise<string> {
  const e = env();
  const flow = { state: newToken(24), nonce: newToken(24), verifier: newToken(48), next: safeReturnPath(next) };
  const { name, ...scope } = flowCookie(host);
  (await cookies()).set(name, JSON.stringify(flow), { ...scope, httpOnly: true, sameSite: 'lax', maxAge: 600 });
  const q = new URLSearchParams({
    client_id: e.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirectUri(host),
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${AUTH_URL}?${q}`;
}

export class GoogleError extends Error {
  constructor(public code: 'cancelled' | 'state' | 'exchange' | 'token' | 'unverified' | 'disabled') {
    super(code);
  }
}

interface IdClaims {
  iss?: string;
  aud?: string;
  exp?: number;
  nonce?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  given_name?: string;
}

/** Finishes the flow, creates or links the account, starts a session and returns where to go next. */
export async function googleFinish(params: URLSearchParams, userAgent: string | null, host?: string | null): Promise<string> {
  const e = env();
  const jar = await cookies();
  const { name, ...scope } = flowCookie(host);
  const raw = jar.get(name)?.value;
  jar.set(name, '', { ...scope, httpOnly: true, sameSite: 'lax', maxAge: 0 });
  if (params.get('error')) throw new GoogleError('cancelled');
  let flow: { state: string; nonce: string; verifier: string; next: string };
  try {
    flow = JSON.parse(raw ?? '');
  } catch {
    throw new GoogleError('state');
  }
  const code = params.get('code');
  if (!code || !flow.state || params.get('state') !== flow.state) throw new GoogleError('state');

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: e.GOOGLE_CLIENT_ID!, client_secret: e.GOOGLE_CLIENT_SECRET!, redirect_uri: googleRedirectUri(host), grant_type: 'authorization_code', code_verifier: flow.verifier }),
  }).catch(() => null);
  if (!res?.ok) throw new GoogleError('exchange');
  const body = (await res.json().catch(() => null)) as { id_token?: string } | null;
  let c: IdClaims;
  try {
    c = JSON.parse(Buffer.from((body?.id_token ?? '').split('.')[1] ?? '', 'base64url').toString('utf8'));
  } catch {
    throw new GoogleError('token');
  }
  const issuerOk = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
  if (!issuerOk || c.aud !== e.GOOGLE_CLIENT_ID || !c.exp || c.exp * 1000 < Date.now() || c.nonce !== flow.nonce || !c.sub || !c.email) throw new GoogleError('token');
  if (c.email_verified !== true && c.email_verified !== 'true') throw new GoogleError('unverified');

  const email = c.email.trim().toLowerCase();
  const db = await getDb();
  const s = schema;
  const [linked] = await db.select({ userId: s.oauthAccounts.userId }).from(s.oauthAccounts).where(and(eq(s.oauthAccounts.provider, 'google'), eq(s.oauthAccounts.subject, c.sub)));
  let userId = linked?.userId;
  if (!userId) {
    const [settings] = await db.select({ signup: schema.eventSettings.publicSignupApproved }).from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID));
    assertAccountCreation(settings?.signup);
    const [existing] = await db.select({ id: s.users.id, verified: s.users.emailVerifiedAt }).from(s.users).where(eq(s.users.email, email));
    if (existing) {
      const roles = await db.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, existing.id));
      if (roles.some(({ role }) => role !== 'applicant' && role !== 'builder')) throw new GoogleError('disabled');
      userId = existing.id;
      if (!existing.verified) {
        // Someone signed up with this address but never proved they own it. Google has proved it for this
        // person, so whatever password was set before must stop working (account pre-hijacking defence).
        await db
          .update(s.users)
          .set({ emailVerifiedAt: new Date(), passwordHash: await hashPassword(newToken(32)), updatedAt: new Date() })
          .where(eq(s.users.id, userId));
        await destroyAllSessions(userId);
      }
      await db.insert(s.oauthAccounts).values({ userId, provider: 'google', subject: c.sub, email }).onConflictDoNothing();
      await audit(db, userId, 'account', l('Google бүртгэл холбогдсон', 'Google account linked'), 'user', userId);
    } else {
      const displayName = (c.given_name || c.name || email.split('@')[0]).trim().slice(0, 40).padEnd(2, '·');
      const passwordHash = await hashPassword(newToken(32)); // no usable password until the owner sets one through "forgot password"
      userId = await db.transaction(async (tx) => {
        const [u] = await tx.insert(s.users).values({ email, passwordHash, emailVerifiedAt: new Date() }).returning({ id: s.users.id });
        await tx.insert(s.userProfiles).values({ userId: u.id, displayName });
        await tx.insert(s.userRoles).values({ userId: u.id, role: 'applicant' });
        await tx.insert(s.oauthAccounts).values({ userId: u.id, provider: 'google', subject: c.sub!, email });
        await audit(tx, u.id, 'account', l('Google-ээр шинэ бүртгэл үүссэн', 'Account created with Google'), 'user', u.id);
        return u.id;
      });
    }
  }
  const [u] = await db.select({ disabled: s.users.disabledAt }).from(s.users).where(eq(s.users.id, userId));
  if (!u || u.disabled) throw new GoogleError('disabled');
  await createSession(userId, userAgent);
  return safeReturnPath(flow.next);
}
