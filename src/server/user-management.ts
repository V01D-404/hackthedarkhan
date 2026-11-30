import { eq } from 'drizzle-orm';
import { l } from '@/lib/i18n/core';
import { hosted, isOwnerEmail } from './access-policy';
import { conflict, lockSettings } from './action-kit';
import { audit } from './audit';
import { getDb, schema as s, type Tx } from './db/client';
import { forbidden, notFound } from './http';
import type { SessionUser } from './auth/session';

export async function managedAccount(tx: Tx, actor: SessionUser, targetId: string) {
  // Serialize role, duty and suspension changes and recheck the actor after taking the lock.
  await lockSettings(tx);
  const [account] = await tx.select({
    id: s.users.id, email: s.users.email, verified: s.users.emailVerifiedAt,
    disabled: s.users.disabledAt, mfa: s.users.totpEnabledAt,
  }).from(s.users).where(eq(s.users.id, targetId));
  if (!account) throw notFound();
  if (targetId === actor.id) throw conflict(l('Өөрийн эрх, төлөвийг эндээс өөрчлөх боломжгүй.', 'You cannot change your own access here.'));
  const actorRoles = await tx.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, actor.id));
  const current = actorRoles.filter(({ role }) => actor.roles.includes(role)).map(({ role }) => role);
  if (!current.includes('admin') && !current.includes('organizer')) throw forbidden();
  if (actor.sessionId && !(await tx.select({ id: s.sessions.id }).from(s.sessions).where(eq(s.sessions.id, actor.sessionId))).length) throw forbidden();
  const roles = (await tx.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, targetId))).map(({ role }) => role).sort();
  const admin = current.includes('admin');
  const owner = admin && (isOwnerEmail(actor.email) || !hosted());
  if (isOwnerEmail(account.email) || (roles.includes('admin') && !owner) || (roles.includes('organizer') && !admin)) throw forbidden();
  return { account, roles, owner, admin };
}

export async function securityChange(tx: Tx, actor: SessionUser, targetId: string, kind: 'role' | 'account', field: string, before: string, after: string) {
  await tx.delete(s.sessions).where(eq(s.sessions.userId, targetId));
  await audit(tx, actor.id, kind, l(`${field}: ${before} → ${after}`, `${field}: ${before} → ${after}`), 'user', targetId);
}

export async function accountHistory(targetId: string) {
  const db = await getDb();
  const r = await db.query.auditLogs.findMany({
    where: (log, { and, eq, inArray }) => and(eq(log.entity, 'user'), eq(log.entityId, targetId), inArray(log.kind, ['account', 'role'])),
    orderBy: (log, { desc }) => desc(log.createdAt),
    columns: { id: true, actorId: true, kind: true, messageMn: true, messageEn: true, createdAt: true },
    limit: 50,
  });
  return r;
}
