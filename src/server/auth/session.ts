// Server-side sessions: random token in an HTTP-only cookie, only its SHA-256 hash in the database.
import { and, eq, gt } from 'drizzle-orm';
import { cookies, headers } from 'next/headers';
import { getDb, schema } from '../db/client';
import type { Role } from '../db/schema';
import { isOwnerEmail, mfaRequired, staffAllowed } from '../access-policy';
import { env } from '../env';
import { LOGIN_HOST, portalRoutingEnabled, workspaceHost } from '../portal-hosts';
import { forbidden, unauthorized } from '../http';
import { admits } from '../darkhan-access';
import { spaceForHost, type HostSpace } from '../access-spaces';
import { portal } from '@/lib/darkhan';
import { hashToken, newToken } from './password';

export const SESSION_COOKIE = 'htd_session';
const LOGIN_SESSION_COOKIE = '__Host-htd_identity';
export const WORKSPACE_SESSION_COOKIE = '__Host-htd_workspace';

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
  /** Event-portal host isolation (access-spaces.ts). Set only when portal routing is on. */
  space?: HostSpace;
}

const STAFF: Role[] = ['crew', 'judge', 'organizer', 'admin'];

const cookieOptions = (expires: Date, forceSecure = false) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: forceSecure || env().APP_URL.startsWith('https://'),
  path: '/',
  expires,
});

async function sessionCookieName() {
  return portalRoutingEnabled() && (await headers()).get('host')?.toLowerCase() === LOGIN_HOST
    ? LOGIN_SESSION_COOKIE
    : SESSION_COOKIE;
}

export async function createSession(userId: string, userAgent: string | null) {
  const db = await getDb();
  const token = newToken();
  const expiresAt = new Date(Date.now() + env().SESSION_DAYS * 86_400_000);
  await db.insert(schema.sessions).values({ tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 200) ?? null });
  const name = await sessionCookieName();
  (await cookies()).set(name, token, cookieOptions(expiresAt, name === LOGIN_SESSION_COOKIE));
}

export async function destroySession() {
  const jar = await cookies();
  const workspace = await workspaceSession((await headers()).get('host')?.toLowerCase() ?? '', jar.get(WORKSPACE_SESSION_COOKIE)?.value);
  if (workspace) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, workspace.id));
  }
  if (workspace || jar.has(WORKSPACE_SESSION_COOKIE)) {
    jar.set(WORKSPACE_SESSION_COOKIE, '', cookieOptions(new Date(0), true));
  }
  if (portalRoutingEnabled() && workspaceHost((await headers()).get('host')?.toLowerCase() ?? '')) return;
  const name = await sessionCookieName();
  const token = jar.get(name)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token)));
  }
  if (name === LOGIN_SESSION_COOKIE) jar.set(name, '', cookieOptions(new Date(0), true));
  else jar.delete(name);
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

async function workspaceSession(host: string, token?: string) {
  if (!portalRoutingEnabled() || !workspaceHost(host)) return null;
  if (!token) return null;
  const db = await getDb();
  const now = new Date();
  const [session] = await db
    .select({ id: schema.sessions.id, userId: schema.sessions.userId, mfaAt: schema.sessions.mfaAt })
    .from(schema.workspaceSessions)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.workspaceSessions.sessionId))
    .where(and(
      eq(schema.workspaceSessions.host, host),
      eq(schema.workspaceSessions.tokenHash, hashToken(token)),
      gt(schema.workspaceSessions.expiresAt, now),
      gt(schema.sessions.expiresAt, now),
    ));
  return session ? { ...session, host } : null;
}

/** Capture only the host and credentials so a stream can revalidate beyond the request callback. */
export async function captureUserReader(): Promise<() => Promise<SessionUser | null>> {
  const host = (await headers()).get('host')?.toLowerCase() ?? '';
  const jar = await cookies();
  if (portalRoutingEnabled() && workspaceHost(host)) {
    const token = jar.get(WORKSPACE_SESSION_COOKIE)?.value;
    return async () => {
      const workspace = await workspaceSession(host, token);
      if (!workspace) return null;
      const user = await loadUser(workspace.userId, workspace);
      return user?.emailVerified && !user.mfa.staffPending && await admits(user, host)
        ? (portal ? { ...user, space: spaceForHost(host) } : user)
        : null;
    };
  }
  const token = jar.get(await sessionCookieName())?.value;
  if (!token) return async () => null;
  const hash = hashToken(token);
  // A routed event portal answers no space's data on login., www. or any other host without a space.
  const space = portal && portalRoutingEnabled() ? null : undefined;
  return async () => {
    const db = await getDb();
    const [s] = await db
      .select({ id: schema.sessions.id, userId: schema.sessions.userId, mfaAt: schema.sessions.mfaAt })
      .from(schema.sessions)
      .where(and(eq(schema.sessions.tokenHash, hash), gt(schema.sessions.expiresAt, new Date())));
    const user = s ? await loadUser(s.userId, s) : null;
    return user && space !== undefined ? { ...user, space } : user;
  };
}

/** The signed-in user, or null. Roles are read from the database on every request. */
export async function currentUser() {
  return (await captureUserReader())();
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
