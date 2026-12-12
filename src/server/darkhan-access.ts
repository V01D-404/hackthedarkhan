import { DARKHAN, portal } from '@/lib/darkhan';
import { activeMentor } from './darkhan-mentors';
import { can, resolveScope, type Actor } from './os-access';
import { withActor } from './os-management';
import type { Tx } from './db/client';
import type { SessionUser } from './auth/session';
import { WORKSPACE_ROLES, type WorkspaceHost } from './portal-hosts';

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
export const hostFor = (role: Space) => (role + '.hackthedarkhan.xyz') as WorkspaceHost;
export async function rolesFor(tx: Tx, actor: Actor) {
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
  if (!portal)
    return (
      WORKSPACE_ROLES[host].length > 0 &&
      (user.roles.includes('admin') || WORKSPACE_ROLES[host].some((r) => user.roles.includes(r)))
    );
  return withActor(user, async (tx, a) => (await rolesFor(tx, a)).some((r) => hostFor(r) === host));
}
