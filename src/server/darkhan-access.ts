import { DARKHAN, portal } from '@/lib/darkhan';
import { activeMentor } from './darkhan-mentors';
import { can, resolveScope, type Actor } from './os-access';
import { withActor } from './os-management';
import type { Tx } from './db/client';
import type { SessionUser } from './auth/session';
import { canEnterWorkspace, type WorkspaceHost } from './portal-hosts';
import { SPACE_HOSTS, spaceForHost, type SpaceId } from './access-spaces';

export const spaces = {
  sponsor: 'Түнш',
  app: 'Оролцогч',
  mentor: 'Ментор',
  judge: 'Шүүгч',
  checkin: 'Ирц',
  org: 'Зохион байгуулагч',
  admin: 'Эрхийн удирдлага',
};
export type Space = keyof typeof spaces;
export const hostFor = (role: Space) => SPACE_HOSTS[role] as WorkspaceHost;
// The labels above and access-spaces.ts must name exactly the same spaces.
const sameSpaces: [Space, SpaceId] extends [SpaceId, Space] ? true : never = true;
void sameSpaces;
/**
 * The spaces of the current request. With portal routing on, a role host answers only its own space
 * (or nothing) and hosts without a space answer none; see access-spaces.ts.
 */
export async function rolesFor(tx: Tx, actor: Actor) {
  const roles = await allRolesFor(tx, actor);
  return actor.space === undefined ? roles : roles.filter((r) => r === actor.space);
}
/** Every space the account is entitled to, whatever host the request came from (login selector, admission). */
export async function allRolesFor(tx: Tx, entitled: Actor) {
  const actor: Actor = { ...entitled, space: undefined };
  const scope = await resolveScope(tx, { kind: 'event', id: DARKHAN });
  const assigned = (role: string) =>
    actor.mfa &&
    actor.grants.some((g) => g.role === role && (g.eventId === DARKHAN || g.organizationId === scope.organizationId));
  const roles: Space[] = [];
  if (actor.mfa && actor.grants.some((g) => g.eventId === DARKHAN && g.role === 'sponsor')) roles.push('sponsor');
  if (assigned('mentor')) roles.push((await activeMentor(tx, actor)) ? 'mentor' : 'app');
  if (assigned('judge')) roles.push('judge');
  if (assigned('volunteer')) roles.push('checkin');
  if (assigned('organizer') || actor.founder) roles.push('org');
  if (can(actor, 'role.manage', scope)) roles.push('admin');
  const staff = actor.grants.some(
    (g) =>
      g.role !== 'participant' &&
      (g.eventId === DARKHAN || g.organizationId === scope.organizationId || g.role === 'super_admin'),
  );
  if ((!roles.length && !staff) || (assigned('participant') && !roles.includes('app'))) roles.unshift('app');
  return roles;
}
export async function admits(user: SessionUser, host: WorkspaceHost) {
  if (!portal) return canEnterWorkspace(host, user);
  const space = spaceForHost(host);
  return !!space && withActor(user, async (tx, a) => (await allRolesFor(tx, a)).includes(space));
}
