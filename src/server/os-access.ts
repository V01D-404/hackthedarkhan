import { DARKHAN } from '@/lib/darkhan';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import type { Scope, ScopedRole } from '@/lib/os-contract';
import type { SessionUser } from './auth/session';
import { isOwnerEmail, staffAllowed } from './access-policy';
import { schema as s, type Tx } from './db/client';
import { forbidden, notFound, unauthorized } from './http';
import { FOUNDER_SPACES, SPACE_GRANT_ROLES, SPACE_PERMISSIONS, type HostSpace } from './access-spaces';

const permissions = {
  founder: ['org.create', 'org.read', 'event.create', 'event.read', 'event.manage', 'role.manage', 'judging.manage', 'judging.score', 'mentor.manage', 'mentor.book', 'enrollment.manage', 'enrollment.apply', 'live.manage'],
  admin: ['org.read', 'event.create', 'event.read', 'event.manage', 'role.manage', 'judging.manage', 'mentor.manage', 'enrollment.manage', 'live.manage'],
  organizer: ['org.read', 'event.read', 'event.manage', 'judging.manage', 'mentor.manage', 'enrollment.manage', 'live.manage'],
  judge: ['event.read', 'judging.score'],
  mentor: ['event.read', 'mentor.book'],
  participant: ['event.read', 'mentor.book', 'enrollment.apply'],
  moderator: ['org.read', 'event.read', 'community.moderate'],
  volunteer: ['event.read', 'checkin.scan'],
  sponsor: ['org.read', 'event.read'],
} as const;
type Permission = (typeof permissions)[keyof typeof permissions][number];
const permissionSet = (role: ScopedRole): readonly Permission[] => role === 'founder' || role === 'super_admin'
  ? [...permissions.founder, ...permissions.moderator, ...permissions.volunteer]
  : permissions[role];

export type ResolvedScope = { eventId: string | null; organizationId: string | null };
export function darkhanAdmin(email:string){
 const exact=(s:string)=>/^[^\s,@;]+@[^\s,@;]+\.[^\s,@;]+$/.test(s)&&s===email.trim().toLowerCase();
 const listed=[process.env.HTD_ZEVQORA_ADMINS,process.env.HTD_COUNCIL_ADMINS].flatMap(v=>v?.split(',')??[]).map(v=>v.trim().toLowerCase());
 return listed.some(exact)||exact((process.env.HTD_EDUCATION_ADMIN??'').trim().toLowerCase());
}
export type Actor = {
  adminApproved?:boolean;
  id: string;
  founder: boolean;
  mfa: boolean;
  grants: (typeof s.scopedRoleGrants.$inferSelect)[];
  /** Host isolation (see access-spaces.ts): undefined = none, null = routed host without a space. */
  space?: HostSpace;
};

export async function lockAccounts(tx: Tx, ids: string[], exclusive: boolean) {
  await tx.select({ id: s.users.id }).from(s.users).where(inArray(s.users.id, ids))
    .orderBy(s.users.id).for(exclusive ? 'update' : 'share');
}

export async function loadActor(tx: Tx, user: SessionUser): Promise<Actor> {
  if (!user.sessionId) throw unauthorized();
  const [fresh] = await tx.select({
    mfaAt: s.sessions.mfaAt, enabled: s.users.totpEnabledAt, email: s.users.email,
    verified: s.users.emailVerifiedAt, disabled: s.users.disabledAt,
  }).from(s.sessions).innerJoin(s.users, eq(s.users.id, s.sessions.userId)).where(and(
    eq(s.sessions.id, user.sessionId), eq(s.sessions.userId, user.id), gt(s.sessions.expiresAt, new Date()),
  )).for('share', { of: s.sessions });
  if (!fresh || fresh.disabled) throw unauthorized();
  if (!fresh.verified) throw forbidden();
  const mfa = !!fresh.enabled && !!fresh.mfaAt && fresh.mfaAt >= fresh.enabled;
  let founder = false;
  if (mfa && isOwnerEmail(fresh.email)) {
    const [legacyAdmin] = await tx.select({ admitted: s.userRoles.staffAuthorized }).from(s.userRoles)
      .where(and(eq(s.userRoles.userId, user.id), eq(s.userRoles.role, 'admin')));
    founder = !!legacyAdmin && (legacyAdmin.admitted || staffAllowed(fresh.email));
  }
  const grants = await tx.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, user.id));
  return { id: user.id, founder, mfa, grants,adminApproved:darkhanAdmin(fresh.email), space: user.space };
}

export async function resolveScope(tx: Tx, scope: Scope): Promise<ResolvedScope> {
  if (scope.kind === 'platform') return { eventId: null, organizationId: null };
  if (scope.kind === 'organization') {
    const [org] = await tx.select({ id: s.organizations.id }).from(s.organizations).where(eq(s.organizations.id, scope.id));
    if (!org) throw notFound();
    return { organizationId: org.id, eventId: null };
  }
  const [row] = await tx.select({ eventId: s.events.id, organizationId: s.events.organizationId }).from(s.events).where(eq(s.events.id, scope.id));
  if (!row?.organizationId) throw notFound();
  return row;
}

const DARKHAN_ADMIN_PERMISSIONS: readonly Permission[] = ['org.read', 'event.read', 'role.manage'];
export function can(actor: Actor, permission: Permission, scope: ResolvedScope) {
  if (actor.space) {
    // Host isolation: on a role host only that space, its grants and its permissions count. The identity host
    // (space null) keeps account-level checks (e.g. MCP consent); its space APIs are refused per route instead.
    const space = actor.space;
    if (!SPACE_PERMISSIONS[space].includes(permission)) return false;
    actor = { ...actor, space: undefined, founder: actor.founder && FOUNDER_SPACES.includes(space),
      grants: actor.grants.filter((g) => SPACE_GRANT_ROLES[space].includes(g.role)) };
  }
  if(scope.eventId===DARKHAN && permission==='judging.score')return actor.mfa&&actor.grants.some(g=>g.eventId===DARKHAN&&g.role==='judge');
  if (actor.founder) return permissionSet('founder').includes(permission);
  return actor.grants.some(grant => {
    if(scope.eventId===DARKHAN && (grant.role==='admin'||grant.role==='super_admin')&&!actor.adminApproved)return false;
    // Darkhan admin space = role management and result publication only; operations need an organizer grant (orgops).
    if(scope.eventId===DARKHAN && (grant.role==='admin'||grant.role==='super_admin')&&!DARKHAN_ADMIN_PERMISSIONS.includes(permission))return false;
    if(scope.eventId===DARKHAN && grant.role==='sponsor')return false;
    if (grant.role !== 'participant' && !actor.mfa) return false;
    const matches = grant.eventId ? grant.eventId === scope.eventId
      : grant.organizationId ? grant.organizationId === scope.organizationId
      : grant.role === 'super_admin';
    return matches && permissionSet(grant.role).includes(permission);
  });
}

export function requirePermission(actor: Actor, permission: Permission, scope: ResolvedScope) {
  if (!can(actor, permission, scope)) throw forbidden();
}

export function canManageRole(actor: Actor, scope: Scope, resolved: ResolvedScope, role: ScopedRole) {
  if (role === 'founder') return false;
  if (scope.kind === 'platform') return actor.founder && role === 'super_admin';
  if (scope.kind === 'organization') {
    return ['admin', 'organizer', 'moderator', 'sponsor'].includes(role)
      && can(actor, 'role.manage', { organizationId: null, eventId: null });
  }
  return ['organizer', 'judge', 'mentor', 'participant', 'moderator', 'volunteer', 'sponsor'].includes(role)
    && can(actor, 'role.manage', resolved);
}

export function grantFilter(scope: Scope) {
  if (scope.kind === 'event') return eq(s.scopedRoleGrants.eventId, scope.id);
  if (scope.kind === 'organization') return eq(s.scopedRoleGrants.organizationId, scope.id);
  return and(isNull(s.scopedRoleGrants.eventId), isNull(s.scopedRoleGrants.organizationId));
}
