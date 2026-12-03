// Server-side sessions: random token in an HTTP-only cookie, only its SHA-256 hash in the database.
import { and, eq, gt } from 'drizzle-orm';
import { cookies, headers } from 'next/headers';
import { portalForHost, PORTALS_ENABLED, PORTAL_DOMAIN } from '@/lib/portals';
import { getDb, schema } from '../db/client';
import type { Role } from '../db/schema';
import { isOwnerEmail, mfaRequired, staffAllowed } from '../access-policy';
import { env } from '../env';
import { forbidden, unauthorized } from '../http';
import { hashToken, newToken } from './password';

export const SESSION_COOKIE = 'htd_session';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  roles: Role[];
  isFixture: boolean;
  /** Second factor: enrolled, passed in this session, and whether staff roles are currently held back for it. */
  mfa: { enabled: boolean; passed: boolean; staffPending: boolean };
  sessionId: string | null;
  isOwner?: boolean;
}

const STAFF: Role[] = ['crew', 'judge', 'organizer', 'admin'];

// Opt-in SSO for the finite, first-party production domain set. No cookie sharing on previews or vercel.app.
const PORTAL_SESSION_COOKIE = '__Secure-htd_portal_session';
async function portalSession() {
  const host = (await headers()).get('host') ?? '';
  return PORTALS_ENABLED && !!portalForHost(host) && env().APP_URL === 'https://login.hackthedarkhan.xyz';
}
const cookieOptions = (expires: Date, shared = false) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: shared || env().APP_URL.startsWith('https://'),
  ...(shared ? { domain: PORTAL_DOMAIN } : {}),
  path: '/',
  expires,
});

export async function createSession(userId: string, userAgent: string | null) {
  const db = await getDb();
  const token = newToken();
  const expiresAt = new Date(Date.now() + env().SESSION_DAYS * 86_400_000);
  await db.insert(schema.sessions).values({ tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 200) ?? null });
  const shared = await portalSession();
  (await cookies()).set(shared ? PORTAL_SESSION_COOKIE : SESSION_COOKIE, token, cookieOptions(expiresAt, shared));
}

export async function destroySession() {
  const jar = await cookies();
  const shared = await portalSession();
  const name = shared ? PORTAL_SESSION_COOKIE : SESSION_COOKIE;
  const token = jar.get(name)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token)));
  }
  if (shared) jar.set(PORTAL_SESSION_COOKIE, '', cookieOptions(new Date(0), true));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

export async function loadUser(userId: string, session: { id: string; mfaAt: Date | null } | null = null): Promise<SessionUser | null> {
  const db = await getDb();
  const [u] = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      verified: schema.users.emailVerifiedAt,
      disabled: schema.users.disabledAt,
      isFixture: schema.users.isFixture,
      totpEnabledAt: schema.users.totpEnabledAt,
      displayName: schema.userProfiles.displayName,
    })
    .from(schema.users)
    .leftJoin(schema.userProfiles, eq(schema.userProfiles.userId, schema.users.id))
    .where(eq(schema.users.id, userId));
  if (!u || u.disabled) return null;
  const rows = await db.select({ role: schema.userRoles.role, authorized: schema.userRoles.staffAuthorized }).from(schema.userRoles).where(eq(schema.userRoles.userId, userId));
  const enabled = !!u.totpEnabledAt;
  const passed = enabled && !!session?.mfaAt && session.mfaAt.getTime() >= u.totpEnabledAt!.getTime();
  // Staff roles need a verified address, the hosted allowlist and — where MFA is required — a passed second factor.
  const admitted = (role: (typeof rows)[number]) => !!u.verified && (staffAllowed(u.email) || role.authorized);
  const secondFactor = !mfaRequired() || passed;
  const roles = rows.filter((r) => !STAFF.includes(r.role) || (admitted(r) && secondFactor)).map((r) => r.role);
  const held = !secondFactor && rows.some((r) => STAFF.includes(r.role) && admitted(r));
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName ?? u.email.split('@')[0],
    emailVerified: !!u.verified,
    roles,
    isOwner: isOwnerEmail(u.email) && roles.includes('admin'),
    isFixture: u.isFixture,
    mfa: { enabled, passed, staffPending: held },
    sessionId: session?.id ?? null,
  };
}

/** The signed-in user, or null. Roles are read from the database on every request — never from the client. */
export async function currentUser(): Promise<SessionUser | null> {
  const shared = await portalSession();
  const token = (await cookies()).get(shared ? PORTAL_SESSION_COOKIE : SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [s] = await db
    .select({ id: schema.sessions.id, userId: schema.sessions.userId, mfaAt: schema.sessions.mfaAt })
    .from(schema.sessions)
    .where(and(eq(schema.sessions.tokenHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date())));
  if (!s) return null;
  return loadUser(s.userId, s);
}

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw unauthorized();
  return u;
}

export const hasRole = (u: SessionUser, ...roles: Role[]) => u.roles.includes('admin') || roles.some((r) => u.roles.includes(r));

export function requireRole(u: SessionUser, ...roles: Role[]) {
  if (!hasRole(u, ...roles)) throw forbidden();
}

/** Mark the current session as having passed the second factor. */
export async function markSessionMfa(sessionId: string) {
  const db = await getDb();
  await db.update(schema.sessions).set({ mfaAt: new Date() }).where(eq(schema.sessions.id, sessionId));
}
