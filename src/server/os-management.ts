import {DARKHAN} from '@/lib/darkhan';
import { and, asc, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { Scope, eventInput, managementInput, roleInput } from '@/lib/os-contract';
import type { SessionUser } from './auth/session';
import { getDb, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { darkhanAdmin,loadActor, lockAccounts, can, canManageRole, grantFilter, resolveScope, requirePermission, type Actor } from './os-access';

export const platform = { organizationId: null, eventId: null };
const conflict = () => new HttpError(409, l('Энэ холбоосын нэр ашиглагдаж байна.', 'That slug is already in use.'), 'slug_conflict');

export async function withActor<T>(user: SessionUser, run: (tx: Tx, actor: Actor) => Promise<T>, targetId?: string) {
  const db = await getDb();
  return db.transaction(async tx => {
    await lockAccounts(tx, targetId ? [user.id, targetId] : [user.id], !!targetId);
    return run(tx, await loadActor(tx, user));
  });
}

export async function listOrganizations(tx: Tx, actor: Actor, after?: string) {
  const visible = actor.grants.filter(grant => grant.organizationId &&
    can(actor, 'org.read', { organizationId: grant.organizationId, eventId: null }));
  const cursor = after ? gt(s.organizations.id, after) : undefined;
  const scope = can(actor, 'org.read', platform) ? undefined
    : inArray(s.organizations.id, visible.map(grant => grant.organizationId!));
  return tx.select().from(s.organizations).where(and(cursor, scope)).orderBy(asc(s.organizations.id)).limit(51);
}

export async function listEvents(tx: Tx, actor: Actor, after?: string) {
  const eligible = actor.grants.filter(grant => can(actor, 'event.read', grant));
  const scope = can(actor, 'event.read', platform) ? undefined
    : or(inArray(s.events.organizationId, eligible.flatMap(g => g.organizationId ? [g.organizationId] : [])),
      inArray(s.events.id, eligible.flatMap(g => g.eventId ? [g.eventId] : [])));
  return tx.select({
    id: s.events.id, name: s.events.name, slug: s.events.slug, organizationId: s.events.organizationId,
    createdAt: s.events.createdAt, phase: s.eventSettings.lifecycle, capacity: s.eventSettings.capacity,
  }).from(s.events).innerJoin(s.eventSettings, eq(s.events.id, s.eventSettings.eventId))
    .where(and(scope, after ? gt(s.events.id, after) : undefined)).orderBy(asc(s.events.id)).limit(51);
}

export async function createOrganization(tx: Tx, actor: Actor, input: z.infer<typeof managementInput>) {
  requirePermission(actor, 'org.create', platform);
  const [created] = await tx.insert(s.organizations).values(input).onConflictDoNothing().returning();
  if (!created) throw conflict();
  await tx.insert(s.osAudit).values({ actorId: actor.id, action: 'organization_created', organizationId: created.id, subject: created.id });
  return created;
}

export async function createEvent(tx: Tx, actor: Actor, input: z.infer<typeof eventInput>) {
  const { capacity, ...event } = input;
  requirePermission(actor, 'event.create', { organizationId: input.organizationId, eventId: null });
  await resolveScope(tx, { kind: 'organization', id: input.organizationId });
  const [created] = await tx.insert(s.events).values(event).onConflictDoNothing().returning();
  if (!created) throw conflict();
  await tx.insert(s.eventSettings).values({ eventId: created.id, lifecycle: 'CONCEPT', capacity });
  await tx.insert(s.osAudit).values({ actorId: actor.id, action: 'event_created', organizationId: created.organizationId, eventId: created.id, subject: created.id });
  return { ...created, phase: 'CONCEPT' as const, capacity };
}

export async function listGrants(tx: Tx, actor: Actor, scope: Scope, after?: string) {
  requirePermission(actor, 'role.manage', await resolveScope(tx, scope));
  return tx.select().from(s.scopedRoleGrants).where(and(grantFilter(scope), after ? gt(s.scopedRoleGrants.id, after) : undefined))
    .orderBy(asc(s.scopedRoleGrants.id)).limit(51);
}

export async function listAudit(tx: Tx, actor: Actor, scope: Scope, after?: string) {
  const resolved = await resolveScope(tx, scope);
  requirePermission(actor, 'role.manage', resolved);
  const filter = resolved.eventId ? eq(s.osAudit.eventId, resolved.eventId)
    : resolved.organizationId ? eq(s.osAudit.organizationId, resolved.organizationId)
    : and(isNull(s.osAudit.eventId), isNull(s.osAudit.organizationId));
  return tx.select().from(s.osAudit).where(and(filter, after ? gt(s.osAudit.id, after) : undefined))
    .orderBy(asc(s.osAudit.id)).limit(51);
}

export async function changeGrant(tx: Tx, actor: Actor, input: z.infer<typeof roleInput>, action: 'grant' | 'revoke') {
  const scope = await resolveScope(tx, input.scope);
  if (!canManageRole(actor, input.scope, scope, input.role)) throw forbidden();
  if (actor.id === input.userId) throw bad(l('Өөрийн эрхийг өөрчлөх боломжгүй.', 'You cannot change your own grant.'));
  const [target] = await tx.select({ email:s.users.email,verified: s.users.emailVerifiedAt, disabled: s.users.disabledAt })
    .from(s.users).where(eq(s.users.id, input.userId));
  if (!target) throw notFound();
  let grant: typeof s.scopedRoleGrants.$inferSelect | undefined;
  if (action === 'grant') {
    if(input.role==='admin'&&scope.organizationId==='hack-the-darkhan'&&(!actor.founder||!darkhanAdmin(target.email)))throw forbidden();
    if (!target.verified || target.disabled) throw forbidden();
    [grant] = await tx.insert(s.scopedRoleGrants).values({
      userId: input.userId, role: input.role, grantedBy: actor.id,
      organizationId: input.scope.kind === 'organization' ? scope.organizationId : null, eventId: scope.eventId,
    }).onConflictDoNothing().returning();
  } else {
    const eventId = scope.eventId;
    const orgId = input.scope.kind === 'organization' ? scope.organizationId : null;
    [grant] = await tx.delete(s.scopedRoleGrants).where(and(
      eq(s.scopedRoleGrants.userId, input.userId), eq(s.scopedRoleGrants.role, input.role),
      eventId ? eq(s.scopedRoleGrants.eventId, eventId) : isNull(s.scopedRoleGrants.eventId),
      orgId ? eq(s.scopedRoleGrants.organizationId, orgId) : isNull(s.scopedRoleGrants.organizationId),
    )).returning();
  }
  if (grant) {
    if(action==='revoke'&&scope.eventId===DARKHAN&&(input.role==='judge'||input.role==='organizer'||input.role==='mentor')){
      await tx.delete(s.osStaffRoster).where(and(eq(s.osStaffRoster.eventId,DARKHAN),eq(s.osStaffRoster.role,input.role),eq(s.osStaffRoster.userId,input.userId)));
    }
    if(action==='revoke'&&input.role==='mentor'&&scope.eventId===DARKHAN){
      await tx.select({id:s.eventSettings.eventId}).from(s.eventSettings).where(eq(s.eventSettings.eventId,DARKHAN)).for('update');
      await tx.update(s.osMentorIntake).set({seat:null}).where(and(eq(s.osMentorIntake.eventId,DARKHAN),eq(s.osMentorIntake.userId,input.userId)));
      await tx.delete(s.osGuidance).where(and(eq(s.osGuidance.eventId,DARKHAN),eq(s.osGuidance.mentorId,input.userId)));
    }
    if(action==='revoke'&&input.role==='sponsor'&&scope.eventId)await tx.update(s.osBadges).set({sponsorEmail:false}).where(and(eq(s.osBadges.eventId,scope.eventId),eq(s.osBadges.userId,input.userId)));
    await tx.delete(s.sessions).where(eq(s.sessions.userId, input.userId));
    await tx.insert(s.osAudit).values({
      actorId: actor.id, action: action === 'grant' ? 'scoped_role_granted' : 'scoped_role_revoked',
      ...scope, subject: input.userId, role: input.role,
    });
  }
  return { changed: !!grant };
}
