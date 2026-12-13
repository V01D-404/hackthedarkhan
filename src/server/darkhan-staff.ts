import { and, eq, gt, isNull, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { DARKHAN as eventId } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import { newToken, hashToken } from './auth/password';
import { type Actor, requirePermission, resolveScope } from './os-access';
import { inviteSignupEnabled } from './access-policy';
import { forbidden } from './http';
const role = z.enum(['judge', 'organizer', 'mentor']);
export const staffLink = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['issue', 'revoke']), role }).strict(),
  z.object({ action: z.literal('approve'), role, userId: z.string().uuid(), enabled: z.boolean() }).strict(),
  z
    .object({
      action: z.literal('claim'),
      token: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9_-]{24}$/),
    })
    .strict(),
]);
export const previewCode = z
  .object({
    token: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{24}$/),
  })
  .strict();
export async function preview(tx: Tx, code: string) {
  if (!inviteSignupEnabled()) throw forbidden();
  const [link] = await tx
    .select({ role: s.osStaffLinks.role })
    .from(s.osStaffLinks)
    .where(
      and(
        eq(s.osStaffLinks.eventId, eventId),
        eq(s.osStaffLinks.hash, digest(code)),
        gt(s.osStaffLinks.expiresAt, new Date()),
      ),
    );
  if (!link) throw forbidden();
  return link;
}
const digest = (token: string) => hashToken('darkhan-staff:' + token);
export async function staffInvite(tx: Tx, a: Actor, data: z.infer<typeof staffLink>) {
  if (!a.mfa) throw forbidden();
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  const links = s.osStaffLinks,
    roster = s.osStaffRoster;
  if (data.action !== 'claim') requirePermission(a, 'role.manage', scope);
  await tx
    .select({ id: s.eventSettings.eventId })
    .from(s.eventSettings)
    .where(eq(s.eventSettings.eventId, eventId))
    .for('update');
  const audit = async (action: string, role: string, subject = eventId as string) => {
    await tx.insert(s.osAudit).values({ ...scope, actorId: a.id, action, subject, role });
  };
  if (data.action === 'approve') {
    if (data.userId === a.id) throw forbidden();
    const [target] = await tx
      .select({ id: s.users.id })
      .from(s.users)
      .where(and(eq(s.users.id, data.userId), isNotNull(s.users.emailVerifiedAt), isNull(s.users.disabledAt)));
    if (!target) throw forbidden();
    if (data.enabled)
      await tx
        .insert(roster)
        .values({ eventId, userId: data.userId, role: data.role, approvedBy: a.id })
        .onConflictDoNothing();
    else
      await tx
        .delete(roster)
        .where(and(eq(roster.eventId, eventId), eq(roster.userId, data.userId), eq(roster.role, data.role)));
    await audit(data.enabled ? 'staff_approved' : 'staff_removed', data.role, data.userId);
    return { changed: true };
  }
  if (data.action === 'revoke') {
    await tx.delete(links).where(and(eq(links.eventId, eventId), eq(links.role, data.role)));
    await audit('staff_link_revoked', data.role);
    return { changed: true };
  }
  if (!inviteSignupEnabled()) throw forbidden();
  if (data.action === 'issue') {
    const token = newToken(18);
    const values = { hash: digest(token), expiresAt: new Date(Date.now() + 24 * 3600000), createdBy: a.id };
    await tx
      .insert(links)
      .values({ eventId, role: data.role, ...values })
      .onConflictDoUpdate({ target: [links.eventId, links.role], set: values });
    await audit('staff_link_rotated', data.role);
    return { token };
  }
  if (data.action !== 'claim') throw forbidden();
  const [row] = await tx
    .select({ role: links.role, approvedBy: roster.approvedBy })
    .from(links)
    .innerJoin(roster, and(eq(roster.eventId, links.eventId), eq(roster.role, links.role), eq(roster.userId, a.id)))
    .innerJoin(s.users, eq(s.users.id, roster.userId))
    .where(
      and(
        eq(links.eventId, eventId),
        eq(links.hash, digest(data.token)),
        gt(links.expiresAt, new Date()),
        isNotNull(s.users.emailVerifiedAt),
        isNotNull(s.users.totpEnabledAt),
        isNull(s.users.disabledAt),
      ),
    );
  if (!row || !row.approvedBy || row.approvedBy === a.id) throw forbidden();
  const [grant] = await tx
    .insert(s.scopedRoleGrants)
    .values({ eventId, role: row.role, userId: a.id, grantedBy: row.approvedBy })
    .onConflictDoNothing()
    .returning();
  if (grant) {
    await audit('staff_link_claimed', row.role, a.id);
    await tx.delete(s.sessions).where(eq(s.sessions.userId, a.id));
  }
  return { claimed: true };
}
