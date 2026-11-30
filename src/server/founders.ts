import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { l } from '@/lib/i18n/core';
import { hosted, isOwnerEmail, ownerEmail, staffAllowed } from './access-policy';
import { lockSettings } from './action-kit';
import { sendPasswordReset } from './accounts';
import { audit } from './audit';
import { hashToken } from './auth/password';
import { getDb, schema as s } from './db/client';
import { emailTransport, sendEmail } from './email';
import { env } from './env';

const invitationNote = 'Founder activation';
const hours = 72;

export async function founderAccount(operation: 'founder-invite' | 'founder-grant', email: string) {
  if (!hosted() || !ownerEmail() || !staffAllowed(email) || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new Error('Founder activation requires hosted mode and an authorized address in HTD_STAFF_EMAILS.');
  }
  const db = await getDb();
  const [account] = await db.select({
    id: s.users.id, verified: s.users.emailVerifiedAt, disabled: s.users.disabledAt,
    fixture: s.users.isFixture, mfa: s.users.totpEnabledAt,
  }).from(s.users).where(eq(s.users.email, email));

  if (operation === 'founder-invite') {
    if (emailTransport() === 'none') throw new Error('Configure verified email delivery before sending founder invitations.');
    if (account?.disabled || account?.fixture) throw new Error('Founder account is suspended or fictional.');
    if (account) {
      if (!(await sendPasswordReset(account.id, email)).sent) throw new Error('Founder reset email delivery failed.');
      return;
    }
    const raw = randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g)!.join('-');
    const [invite] = await db.transaction(async (tx) => {
      await lockSettings(tx);
      await tx.update(s.inviteCodes).set({ expiresAt: new Date() }).where(and(eq(s.inviteCodes.email, email), eq(s.inviteCodes.note, invitationNote), isNull(s.inviteCodes.usedAt)));
      return tx.insert(s.inviteCodes).values({ codeHash: hashToken(raw), email, note: invitationNote, expiresAt: new Date(Date.now() + hours * 3600_000) }).returning({ id: s.inviteCodes.id });
    });
    const result = await sendEmail({
      to: email,
      subject: 'Hack the Darkhan · Үүсгэн байгуулагчийн бүртгэл',
      text: `Бүртгэлээ ${env().APP_URL}/register дээр үүсгэнэ үү. Нэг удаагийн урилгын код: ${raw}. Код ${hours} цаг хүчинтэй. Имэйлээ баталгаажуулаад /account хэсгээс хоёр алхамт баталгаажуулалт идэвхжүүлнэ үү.`,
    });
    if (!result.sent) {
      await db.update(s.inviteCodes).set({ expiresAt: new Date() }).where(eq(s.inviteCodes.id, invite.id));
      throw new Error('Founder invitation email delivery failed.');
    }
    await audit(db, null, 'account', l('Үүсгэн байгуулагчийн урилга илгээсэн', 'Founder invitation sent'), 'invite', invite.id);
    return;
  }

  if (!account?.verified || !account.mfa || account.disabled || account.fixture) throw new Error('The founder must verify email and enroll TOTP before privileges are granted.');
  await db.transaction(async (tx) => {
    await lockSettings(tx);
    const [fresh] = await tx.select({ verified: s.users.emailVerifiedAt, disabled: s.users.disabledAt, mfa: s.users.totpEnabledAt }).from(s.users).where(eq(s.users.id, account.id));
    if (!fresh?.verified || !fresh.mfa || fresh.disabled) throw new Error('Founder verification or TOTP changed.');
    const owner = isOwnerEmail(email);
    const [primary] = await tx.select({ id: s.users.id }).from(s.users).innerJoin(s.userRoles, eq(s.userRoles.userId, s.users.id))
      .where(and(eq(s.users.email, ownerEmail()), eq(s.userRoles.role, 'admin'), isNull(s.users.disabledAt)));
    if (!owner && !primary) throw new Error('Activate and authorize the primary owner first.');
    const previous = (await tx.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, account.id))).map((r) => r.role).sort();
    if (previous.includes('admin') && previous.includes('organizer')) return;
    const cutoff = new Date(Date.now() - hours * 3600_000);
    const [invite] = await tx.select({ id: s.inviteCodes.id }).from(s.inviteCodes)
      .where(and(eq(s.inviteCodes.usedBy, account.id), eq(s.inviteCodes.note, invitationNote), gt(s.inviteCodes.usedAt, cutoff)));
    const [reset] = await tx.select({ id: s.authTokens.id }).from(s.authTokens)
      .where(and(eq(s.authTokens.userId, account.id), eq(s.authTokens.purpose, 'reset_password'), gt(s.authTokens.usedAt, cutoff)));
    if (!invite && !reset) throw new Error('The founder must complete a recent invitation or an email password reset.');
    await tx.insert(s.userRoles).values((['admin', 'organizer'] as const).map((role) => ({ userId: account.id, role, staffAuthorized: true, grantedBy: primary?.id ?? null })))
      .onConflictDoUpdate({ target: [s.userRoles.userId, s.userRoles.role], set: { staffAuthorized: true } });
    await tx.delete(s.sessions).where(eq(s.sessions.userId, account.id));
    const next = [...new Set([...previous, 'admin', 'organizer'])].sort().join(', ');
    await audit(tx, primary?.id ?? null, 'role', l(`Үүсгэн байгуулагч: ${previous.join(', ')} → ${next}`, `Founder: ${previous.join(', ')} → ${next}`), 'user', account.id);
  });
}
