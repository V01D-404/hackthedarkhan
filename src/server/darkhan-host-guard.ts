// Request-level host isolation for event APIs (package `access`). The permission check in os-access `can()`
// already ignores other spaces; these guards also cover own-data resources that never call `can()`.
import { l } from '@/lib/i18n/core';
import { HttpError } from './http';
import { OPERATION_SPACES, RESOURCE_SPACES, spaceAllows, type HostSpace, type SpaceId } from './access-spaces';

export const wrongHost = () =>
  new HttpError(403, l('Энэ ажлын хэсгийг зөвхөн өөрийн хаягаар нээнэ үү.', 'Open this workspace on its own address.'), 'wrong_host');

export function requireSpace(space: HostSpace, allowed: readonly SpaceId[]) {
  if (!spaceAllows(space, allowed)) throw wrongHost();
}

/**
 * Event API (`/api/v2/events/[eventId]/[resource]`, signed-in part): never on a routed host without a space
 * (login., www.), and a listed resource only on its own space's host.
 */
export function requireResourceSpace(user: { space?: HostSpace }, method: string, resource: string) {
  if (user.space === null) throw wrongHost();
  const allowed = RESOURCE_SPACES[method + ' ' + resource];
  if (allowed) requireSpace(user.space, allowed);
}

/** Portal operations: participant actions on app., mentor notes on mentor., management on org./admin. */
export function requireOperationSpace(actor: { space?: HostSpace }, action: string) {
  const allowed = Object.hasOwn(OPERATION_SPACES, action) ? OPERATION_SPACES[action] : 'any';
  if (allowed === 'any') {
    if (actor.space === null) throw wrongHost();
    return;
  }
  requireSpace(actor.space, allowed);
}
