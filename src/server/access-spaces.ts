// Host isolation for the 2027 event portal (package `access`). Plain module: no server-only imports, so the
// permission check, the session reader, server components and tests can all share one source of truth.
//
// With HTD_PORTAL_ROUTING=1 and the event portal on, every request carries the space of its host:
//   - a role host (app., mentor., judge., checkin., org./organization., admin., sponsor.) → that space only;
//   - any other host (login., www., api., status. …)                                      → null: no space;
//   - routing off (local, tests, scripts, MCP bearer calls)                                 → undefined: unrestricted.
// A user with several roles therefore has to switch hosts; one role's data never answers on another role's host.
import type { ScopedRole } from '@/lib/os-contract';

export const SPACE_IDS = ['sponsor', 'app', 'mentor', 'judge', 'checkin', 'org', 'admin'] as const;
export type SpaceId = (typeof SPACE_IDS)[number];
/** undefined = no host isolation (routing off); null = a routed request on a host without a space. */
export type HostSpace = SpaceId | null | undefined;

export const SPACE_HOSTS: Record<SpaceId, string> = {
  sponsor: 'sponsor.hackthedarkhan.xyz',
  app: 'app.hackthedarkhan.xyz',
  mentor: 'mentor.hackthedarkhan.xyz',
  judge: 'judge.hackthedarkhan.xyz',
  checkin: 'checkin.hackthedarkhan.xyz',
  // The event build serves the organizer portal on org.; organization. redirects there (see proxy).
  org: 'org.hackthedarkhan.xyz',
  admin: 'admin.hackthedarkhan.xyz',
};

const HOST_SPACES: Record<string, SpaceId> = {
  ...Object.fromEntries(SPACE_IDS.map((space) => [SPACE_HOSTS[space], space])),
  'organization.hackthedarkhan.xyz': 'org',
};

/** The space a host serves, or null for hosts without one. */
export function spaceForHost(host: string): SpaceId | null {
  return Object.hasOwn(HOST_SPACES, host) ? HOST_SPACES[host] : null;
}

/** Which grants count inside a space. Founder powers only count in the organizer and admin spaces. */
export const SPACE_GRANT_ROLES: Record<SpaceId, readonly ScopedRole[]> = {
  sponsor: ['sponsor'],
  app: ['participant', 'mentor'],
  mentor: ['mentor'],
  judge: ['judge'],
  checkin: ['volunteer'],
  org: ['organizer', 'moderator'],
  admin: ['admin', 'super_admin'],
};
export const FOUNDER_SPACES: readonly SpaceId[] = ['org', 'admin'];

/** Permissions a space may exercise at all, whatever else the account holds. */
export const SPACE_PERMISSIONS: Record<SpaceId, readonly string[]> = {
  sponsor: ['org.read', 'event.read'],
  app: ['event.read', 'mentor.book', 'enrollment.apply'],
  mentor: ['event.read', 'mentor.book'],
  judge: ['event.read', 'judging.score'],
  checkin: ['event.read', 'checkin.scan'],
  org: ['org.read', 'event.read', 'event.manage', 'judging.manage', 'mentor.manage', 'enrollment.manage', 'live.manage', 'community.moderate'],
  // Admin space = role management and result publication (os-judging publishes with role.manage) only;
  // operations data stays in the organizer space (matches DARKHAN_ADMIN_PERMISSIONS in os-access).
  admin: ['org.read', 'event.read', 'role.manage'],
};

/** True when a request in `space` may use something that belongs to one of `allowed`. */
export const spaceAllows = (space: HostSpace, allowed: readonly SpaceId[]) => space === undefined || (space !== null && allowed.includes(space));

/**
 * Event API resources that return or change one person's own data without a permission check
 * (their application, ticket, team, project) or that belong to one space. Keyed by "METHOD resource".
 * Resources not listed stay governed by the permission check alone.
 */
export const RESOURCE_SPACES: Record<string, readonly SpaceId[]> = {
  'GET application': ['app'],
  'PUT application': ['app'],
  'GET team-invitations': ['app'],
  'PUT team-invitations': ['app'],
  'POST team-invitations': ['app'],
  'GET project': ['app'],
  'PUT project': ['app'],
  'POST teams': ['app'],
  'POST submissions': ['app'],
  'GET ticket': ['app'],
  'POST ticket': ['app'],
  'GET certificate': ['app'],
  'PUT certificate': ['org'],
  'POST check-in': ['checkin'],
  'GET judge-work': ['judge'],
  'PUT judge-work': ['judge'],
  'POST conflicts': ['judge'],
  'GET applications': ['org'],
  'PUT applications': ['org'],
  'GET form': ['org'],
  'PUT form': ['org'],
  'GET live-operations': ['org'],
  'PUT live': ['org'],
};

/** Event operations (briefings, stock, schools, tasks, notices, logos …) belong to the organizer space only. */
export const MANAGEMENT_SPACES: readonly SpaceId[] = ['org'];
/**
 * Portal operations (`operate`) and the spaces they belong to. Badge/profile edits work in every space.
 * Actions added later and not listed here are refused only outside a space; their own checks still apply.
 */
export const OPERATION_SPACES: Record<string, readonly SpaceId[] | 'any'> = {
  badge: 'any',
  coach: ['app'],
  request: ['app'],
  respond: ['app'],
  claim: ['app'],
  note: ['mentor'],
  ...Object.fromEntries(['briefing', 'stock', 'mentor', 'task', 'school', 'unschool', 'toggle', 'notice', 'logo']
    .map((action) => [action, MANAGEMENT_SPACES])),
};
