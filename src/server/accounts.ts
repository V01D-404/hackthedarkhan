// Accounts: open sign-up with email verification, sign-in with lockout, resend with a cooldown,
// password recovery, profile. Creating an account needs no code and no organizer approval; applying to
// the hackathon is a separate, lifecycle-gated workflow (see actions.ts). All inputs are validated with Zod.
import { isNotNull, and, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { l } from '@/lib/i18n/core';
import { accountCreationEnabled, assertAccountCreation, hosted, inviteSignupEnabled, isOwnerEmail } from './access-policy';
import { audit } from './audit';
import { hashPassword, hashToken, newToken, verifyPassword } from './auth/password';
import { createSession, destroyAllSessions, markSessionMfa, type SessionUser } from './auth/session';
import { newTotpSecret, otpauthUri, verifyTotp } from './auth/totp';
import { EVENT_ID, getDb, schema } from './db/client';
import { emailTransport, sendEmail } from './email';
import { resetMail, verificationMail } from './email-templates';
import { env } from './env';
import { bad, forbidden, HttpError } from './http';
import { rateLimit } from './rate-limit';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(10).max(200);
export const nameSchema = z.string().trim().min(2).max(40);
const tokenString = z.string().min(20).max(200);

export const registerSchema = z.object({ email: emailSchema, password: passwordSchema, displayName: nameSchema, locale: z.enum(['mn', 'en']).default('mn'), inviteCode: z.string().trim().max(80).optional() });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(200) });
export const tokenSchema = z.object({ token: tokenString });
/** Resend: by address (after sign-up / a refused sign-in) or by the expired link's own token. */
export const resendSchema = z.object({ email: emailSchema.optional(), token: tokenString.optional() });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ token: tokenString, password: passwordSchema });
export const profileSchema = z.object({ displayName: nameSchema, locale: z.enum(['mn', 'en']).optional() });
export const changePasswordSchema = z.object({ current: z.string().min(1).max(200), next: passwordSchema });

/** Seconds between two verification emails to the same address. */
export const RESEND_COOLDOWN = 60;
/** Where a freshly verified participant lands. */
export const DASHBOARD_PATH = '/builder';

const cooldownError = () => new HttpError(429, l(`Дахин илгээхээс өмнө ${RESEND_COOLDOWN} секунд хүлээнэ үү.`, `Please wait ${RESEND_COOLDOWN} seconds before sending again.`), 'cooldown');
const deliveryError = () => new HttpError(502, l('Имэйл илгээж чадсангүй. Хэсэг хугацааны дараа дахин илгээнэ үү.', 'The email could not be sent. Please try sending it again shortly.'), 'email_failed');

async function issueToken(userId: string, purpose: 'verify_email' | 'reset_password', minutes: number) {
  const db = await getDb();
  const token = newToken();
  await db.insert(schema.authTokens).values({ userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + minutes * 60_000) });
  return token;
}

async function localeOf(userId: string): Promise<'mn' | 'en'> {
  const db = await getDb();
  const [p] = await db.select({ locale: schema.userProfiles.locale }).from(schema.userProfiles).where(eq(schema.userProfiles.userId, userId));
  return p?.locale === 'en' ? 'en' : 'mn';
}

/** Sends a fresh verification link. Starts the per-address cooldown; throws 'cooldown' while it runs. */
async function sendVerification(userId: string, email: string) {
  await rateLimit(`verify-mail:${email}`, 1, RESEND_COOLDOWN, { exact: true, error: cooldownError });
  const token = await issueToken(userId, 'verify_email', 60 * 24);
  const res = await sendEmail(verificationMail(email, `${env().APP_URL}/verify?token=${token}`, await localeOf(userId)));
  if (!res.sent && res.transport !== 'none') throw deliveryError();
}

/** What the screens say after a link was requested. 'none' = this server has no email provider configured. */
const delivery = () => (emailTransport() === 'none' ? ('none' as const) : ('email' as const));

/** Create an account. Open to everyone; responds identically for new and already-registered addresses. */
const badInvite = () => new HttpError(403, l('Урилгын код хүчингүй, хугацаа дууссан эсвэл энэ имэйлд зориулагдаагүй.', 'This invitation code is invalid, expired or meant for another address.'), 'bad_invite');

export async function register(input: z.infer<typeof registerSchema>) {
  // Public sign-up may be closed; a single-use invitation bound to this address still works (founder testing).
  const hasInvite = inviteSignupEnabled() && !!input.inviteCode;
  if (hosted() && process.env.HTD_ACCOUNT_CREATION !== 'open' && !hasInvite) assertAccountCreation();
  if (hosted() && emailTransport() === 'none') throw deliveryError();
  const db = await getDb();
  const [settings] = hosted() ? await db.select({ signup: schema.eventSettings.publicSignupApproved }).from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID)) : [];
  const viaInvite = hasInvite || !accountCreationEnabled(settings?.signup);
  if (viaInvite && !hasInvite) assertAccountCreation(settings?.signup);
  const [existing] = await db.select({ id: schema.users.id, verified: schema.users.emailVerifiedAt, disabled: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, input.email));
  if (!existing) {
    const passwordHash = await hashPassword(input.password);
    const userId = await db.transaction(async (tx) => {
      const [u] = await tx.insert(schema.users).values({ email: input.email, passwordHash }).returning({ id: schema.users.id });
      if (viaInvite) {
        const used = await tx
          .update(schema.inviteCodes)
          .set({ usedAt: new Date(), usedBy: u.id })
          .where(and(eq(schema.inviteCodes.codeHash, hashToken(input.inviteCode!.toUpperCase())), eq(schema.inviteCodes.email, input.email), isNull(schema.inviteCodes.usedAt), gt(schema.inviteCodes.expiresAt, new Date())))
          .returning({ id: schema.inviteCodes.id });
        if (!used.length) throw badInvite(); // rolls back the account too
      }
      await tx.insert(schema.userProfiles).values({ userId: u.id, displayName: input.displayName, locale: input.locale });
      await tx.insert(schema.userRoles).values({ userId: u.id, role: 'applicant' });
      await audit(tx, u.id, 'account', l('Шинэ бүртгэл үүссэн', 'Account created'), 'user', u.id);
      return u.id;
    });
    await sendVerification(userId, input.email);
  } else if (!existing.verified && !existing.disabled) {
    // Signed up before but never confirmed: send the link again (the stored password is not changed).
    await sendVerification(existing.id, input.email).catch((err) => {
      if (!(err instanceof HttpError && err.code === 'cooldown')) throw err;
    });
  }
  return { ok: true, delivery: delivery(), cooldown: RESEND_COOLDOWN, message: l('Баталгаажуулах холбоос илгээлээ. Имэйлээ шалгана уу.', 'We sent a verification link. Check your inbox.') };
}

const invalidLogin = () => new HttpError(401, l('Имэйл эсвэл нууц үг буруу.', 'Incorrect email or password.'), 'invalid_login');

export async function login(input: z.infer<typeof loginSchema>, userAgent: string | null) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, input.email));
  if (!u) {
    await hashPassword(input.password); // keep timing similar for unknown emails
    throw invalidLogin();
  }
  if (u.disabledAt) throw invalidLogin();
  if (u.lockedUntil && u.lockedUntil.getTime() > Date.now()) throw new HttpError(429, l('Олон удаа буруу оролдсон тул түр түгжигдлээ. 15 минутын дараа оролдоно уу.', 'Temporarily locked after repeated failures. Try again in 15 minutes.'), 'locked');
  const ok = await verifyPassword(input.password, u.passwordHash);
  if (!ok) {
    const fails = u.failedLogins + 1;
    await db
      .update(schema.users)
      .set({ failedLogins: fails >= 8 ? 0 : fails, lockedUntil: fails >= 8 ? new Date(Date.now() + 15 * 60_000) : null })
      .where(eq(schema.users.id, u.id));
    throw invalidLogin();
  }
  await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, u.id));
  // Only said after the password was right, so it does not reveal which addresses exist.
  if (!u.emailVerifiedAt) throw new HttpError(403, l('Эхлээд имэйл хаягаа баталгаажуулна уу.', 'Verify your email address first.'), 'unverified');
  await createSession(u.id, userAgent);
  // Staff with a second factor are asked for their code next; until then staff roles stay held back.
  return { ok: true, mfa: u.totpEnabledAt ? ('required' as const) : undefined, message: l('Нэвтэрлээ.', 'Signed in.') };
}

const badLink = () => bad(l('Холбоос хүчингүй байна.', 'This link is not valid.'), 'bad_token');
const expiredLink = () => new HttpError(410, l('Холбоосын хугацаа дууссан байна.', 'This link has expired.'), 'expired_token');
const usedLink = () => new HttpError(409, l('Энэ холбоосыг аль хэдийн ашигласан байна.', 'This link has already been used.'), 'used_token');

async function consumeToken(token: string, purpose: 'verify_email' | 'reset_password') {
  const db = await getDb();
  const t = schema.authTokens;
  // Single use: the UPDATE only succeeds once.
  const rows = await db
    .update(t)
    .set({ usedAt: new Date() })
    .where(and(eq(t.tokenHash, hashToken(token)), eq(t.purpose, purpose), isNull(t.usedAt), gt(t.expiresAt, new Date())))
    .returning({ userId: t.userId });
  if (rows[0]) return rows[0].userId;
  // Say why, so the screen can offer the right next step.
  const [row] = await db.select({ usedAt: t.usedAt }).from(t).where(and(eq(t.tokenHash, hashToken(token)), eq(t.purpose, purpose)));
  if (!row) throw badLink();
  throw row.usedAt ? usedLink() : expiredLink();
}

/** Confirms the address, activates the account and signs the person in (the link proves they own the inbox). */
export async function verifyEmail(token: string, userAgent: string | null) {
  const userId = await consumeToken(token, 'verify_email');
  const db = await getDb();
  const [u] = await db.update(schema.users).set({ emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(schema.users.id, userId)).returning({ disabled: schema.users.disabledAt });
  if (!u || u.disabled) throw badLink();
  await audit(db, userId, 'account', l('Имэйл баталгаажсан', 'Email verified'), 'user', userId);
  await createSession(userId, userAgent);
  return { ok: true, redirect: DASHBOARD_PATH, message: l('Имэйл баталгаажлаа. Бүртгэл идэвхжлээ.', 'Email verified. Your account is active.') };
}

/**
 * Sends the verification link again. Callable without a session; the answer is the same whether or not
 * the address has an unverified account, and the cooldown applies to every address alike.
 */
export async function resendVerification(input: z.infer<typeof resendSchema>, sessionUser: { id: string; email: string } | null) {
  const db = await getDb();
  let target: { id: string; email: string } | null = sessionUser;
  if (!target && input.token) {
    const [row] = await db
      .select({ id: schema.users.id, email: schema.users.email })
      .from(schema.authTokens)
      .innerJoin(schema.users, eq(schema.users.id, schema.authTokens.userId))
      .where(and(eq(schema.authTokens.tokenHash, hashToken(input.token)), eq(schema.authTokens.purpose, 'verify_email')));
    if (!row) throw badLink();
    target = row;
  }
  const email = target?.email ?? input.email;
  if (!email) throw bad(l('Имэйл хаягаа оруулна уу.', 'Enter your email address.'));
  const [u] = await db.select({ id: schema.users.id, verified: schema.users.emailVerifiedAt, disabled: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, email));
  if (u && !u.verified && !u.disabled) await sendVerification(u.id, email);
  else await rateLimit(`verify-mail:${email}`, 1, RESEND_COOLDOWN, { exact: true, error: cooldownError }); // same cooldown, nothing sent
  return { ok: true, delivery: delivery(), cooldown: RESEND_COOLDOWN, message: l('Баталгаажуулах холбоосыг дахин илгээлээ.', 'Verification link sent again.') };
}

export async function sendPasswordReset(userId: string, email: string) {
  const token = await issueToken(userId, 'reset_password', 60);
  return sendEmail(resetMail(email, `${env().APP_URL}/reset?token=${token}`, await localeOf(userId)));
}

export async function forgotPassword(email: string) {
  const db = await getDb();
  const [u] = await db.select({ id: schema.users.id, disabled: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, email));
  if (u && !u.disabled) {
    await sendPasswordReset(u.id, email);
  }
  // Same answer whether or not the address exists.
  return { ok: true, message: l('Хэрэв ийм бүртгэл байгаа бол сэргээх холбоос илгээгдлээ.', 'If that account exists, a reset link has been sent.') };
}

export async function resetPassword(token: string, password: string) {
  const userId = await consumeToken(token, 'reset_password');
  const db = await getDb();
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, updatedAt: new Date() })
    .where(eq(schema.users.id, userId));
  // The reset link arrived in the inbox, so it proves ownership of the address as well.
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(and(eq(schema.users.id, userId), isNull(schema.users.emailVerifiedAt)));
  await destroyAllSessions(userId); // every existing session is signed out
  await audit(db, userId, 'account', l('Нууц үг сэргээгдсэн', 'Password reset'), 'user', userId);
  return { ok: true, message: l('Нууц үг шинэчлэгдлээ. Шинэ нууц үгээрээ нэвтэрнэ үү.', 'Password updated. Sign in with your new password.') };
}

export async function changePassword(userId: string, current: string, next: string, userAgent: string | null) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!u || !(await verifyPassword(current, u.passwordHash))) throw forbidden();
  await db.update(schema.users).set({ passwordHash: await hashPassword(next), updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await destroyAllSessions(userId);
  await createSession(userId, userAgent);
  return { ok: true, message: l('Нууц үг солигдлоо. Бусад төхөөрөмжөөс гарлаа.', 'Password changed. Other devices were signed out.') };
}

export async function updateProfile(userId: string, input: z.infer<typeof profileSchema>) {
  const db = await getDb();
  await db
    .update(schema.userProfiles)
    .set({ displayName: input.displayName, ...(input.locale ? { locale: input.locale } : {}), updatedAt: new Date() })
    .where(eq(schema.userProfiles.userId, userId));
  return { ok: true, message: l('Профайл хадгалагдлаа.', 'Profile saved.') };
}

// ───────────── second factor (TOTP) ─────────────
/** Start enrolment: store a fresh (not yet enabled) secret and return it once for the authenticator app. */
export async function mfaSetup(user: SessionUser) {
  const db = await getDb();
  const [u] = await db.select({ enabled: schema.users.totpEnabledAt }).from(schema.users).where(eq(schema.users.id, user.id));
  if (u?.enabled) throw new HttpError(409, l('Хоёр алхамт баталгаажуулалт аль хэдийн идэвхтэй.', 'Two-step verification is already on.'), 'mfa_on');
  const secret = newTotpSecret();
  await db.update(schema.users).set({ totpSecret: secret }).where(eq(schema.users.id, user.id));
  return { ok: true, secret, uri: otpauthUri(secret, user.email) };
}

async function checkCode(userId: string, code: string) {
  await rateLimit(`mfa:${userId}`, 10, 600, { exact: true });
  const db = await getDb();
  const [u] = await db.select({ secret: schema.users.totpSecret, enabled: schema.users.totpEnabledAt }).from(schema.users).where(eq(schema.users.id, userId));
  if (!u?.secret || !verifyTotp(u.secret, code)) throw new HttpError(400, l('Код буруу байна. Апп дээрх шинэ кодыг оруулна уу.', 'Incorrect code. Enter the current code from your app.'), 'bad_code');
  return u;
}

export async function mfaEnable(user: SessionUser, code: string) {
  await checkCode(user.id, code);
  const db = await getDb();
  await db.update(schema.users).set({ totpEnabledAt: new Date(Date.now() - 1000) }).where(eq(schema.users.id, user.id));
  if (user.sessionId) await markSessionMfa(user.sessionId);
  await audit(db, user.id, 'account', l('Хоёр алхамт баталгаажуулалт идэвхжсэн', 'Two-step verification enabled'), 'user', user.id);
  return { ok: true, message: l('Хоёр алхамт баталгаажуулалт идэвхжлээ.', 'Two-step verification is on.') };
}

export async function mfaVerify(user: SessionUser, code: string) {
  const u = await checkCode(user.id, code);
  if (!u.enabled) throw bad(l('Эхлээд хоёр алхамт баталгаажуулалтаа идэвхжүүлнэ үү.', 'Turn on two-step verification first.'));
  if (user.sessionId) await markSessionMfa(user.sessionId);
  return { ok: true, message: l('Баталгаажлаа. Ажилтны эрх нээгдлээ.', 'Verified. Staff access unlocked.') };
}

export async function mfaDisable(user: SessionUser, password: string, code: string) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  if (!u || !(await verifyPassword(password, u.passwordHash))) throw forbidden();
  await checkCode(user.id, code);
  await db.update(schema.users).set({ totpSecret: null, totpEnabledAt: null }).where(eq(schema.users.id, user.id));
  await audit(db, user.id, 'account', l('Хоёр алхамт баталгаажуулалт унтраасан', 'Two-step verification disabled'), 'user', user.id);
  return { ok: true, message: l('Хоёр алхамт баталгаажуулалт унтарлаа.', 'Two-step verification is off.') };
}

// ───────────── data rights: export and deletion ─────────────
/** Everything stored about the caller, in one JSON document (restricted fields included — it is their data). */
export async function exportAccount(user: SessionUser) {
  const db = await getDb();
  const s = schema;
  const [u] = await db.select({ email: s.users.email, createdAt: s.users.createdAt, verifiedAt: s.users.emailVerifiedAt }).from(s.users).where(eq(s.users.id, user.id));
  const [profile] = await db.select().from(s.userProfiles).where(eq(s.userProfiles.userId, user.id));
  const apps = await db.select().from(s.applications).where(eq(s.applications.userId, user.id));
  const appIds = apps.map((a) => a.id);
  const sensitive = appIds.length ? await db.select().from(s.participantSensitive).where(eq(s.participantSensitive.applicationId, appIds[0])) : [];
  const consents = await db.select({ kind: s.consentRecords.kind, policyVersion: s.consentRecords.policyVersion, guardianName: s.consentRecords.guardianName, guardianRelation: s.consentRecords.guardianRelation, confirmedAt: s.consentRecords.confirmedAt, verifiedAt: s.consentRecords.verifiedAt, withdrawnAt: s.consentRecords.withdrawnAt, createdAt: s.consentRecords.createdAt }).from(s.consentRecords).where(eq(s.consentRecords.userId, user.id));
  const tickets = appIds.length ? await db.select({ token: s.participantTickets.token, checkedInAt: s.participantTickets.checkedInAt, checkedOutAt: s.participantTickets.checkedOutAt }).from(s.participantTickets).where(eq(s.participantTickets.applicationId, appIds[0])) : [];
  const support = await db.select({ kind: s.supportRequests.kind, message: s.supportRequests.message, answer: s.supportRequests.answer, createdAt: s.supportRequests.createdAt }).from(s.supportRequests).where(eq(s.supportRequests.userId, user.id));
  const notices = await db.select({ message: s.notifications.messageMn, createdAt: s.notifications.createdAt }).from(s.notifications).where(eq(s.notifications.userId, user.id));
  const questions = await db.select({ question: s.qaPosts.question, answer: s.qaPosts.answer, status: s.qaPosts.status }).from(s.qaPosts).where(eq(s.qaPosts.authorId, user.id));
  const certs = appIds.length ? await db.select({ code: s.certificates.code, kind: s.certificates.kind, createdAt: s.certificates.createdAt }).from(s.certificates).where(eq(s.certificates.applicationId, appIds[0])) : [];
  const [eventApplications, scopedRoles, teamMemberships, teamInvitations, authoredSubmissions, assignedEvaluations] = await Promise.all([
    db.select().from(s.osApplications).where(eq(s.osApplications.userId, user.id)),
    db.select({ role: s.scopedRoleGrants.role, eventId: s.scopedRoleGrants.eventId, organizationId: s.scopedRoleGrants.organizationId, createdAt: s.scopedRoleGrants.createdAt })
      .from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, user.id)),
    db.select().from(s.osTeamMembers).where(eq(s.osTeamMembers.userId, user.id)),
    db.select().from(s.osTeamInvites).where(eq(s.osTeamInvites.userId, user.id)),
    db.select().from(s.osSubmissions).where(eq(s.osSubmissions.submittedBy, user.id)),
    db.select().from(s.osAssignments).where(eq(s.osAssignments.judgeId, user.id)),
  ]);
  await audit(db, user.id, 'account', l('Хувийн мэдээллээ татаж авсан', 'Personal data exported'), 'user', user.id);
  return { exportedAt: new Date().toISOString(), account: u, profile, roles: user.roles, applications: apps, restricted: sensitive, consents, tickets, support, notifications: notices, questions, certificates: certs, os: { eventApplications, scopedRoles, teamMemberships, teamInvitations, authoredSubmissions, assignedEvaluations } };
}

export const deleteSchema = z.object({ password: z.string().min(1).max(200), confirm: z.literal('DELETE') });

/**
 * Self-service deletion. Refused for the last administrator. Once the event is live (or over) with a
 * registration on file, deletion becomes a reviewed request so that results and disputes stay intact.
 */
export async function deleteAccount(user: SessionUser, password: string) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  if (!u || !(await verifyPassword(password, u.passwordHash))) throw forbidden();
  if (isOwnerEmail(u.email)) throw forbidden();
  const admins = (await db.execute(sql`select count(*)::int as n from user_roles where role = 'admin'`)) as unknown as { rows: { n: number }[] };
  const isAdmin = (await db.select().from(schema.userRoles).where(and(eq(schema.userRoles.userId, user.id), eq(schema.userRoles.role, 'admin')))).length > 0;
  if (isAdmin && Number(admins.rows[0]?.n ?? 0) <= 1) throw new HttpError(409, l('Сүүлчийн администраторын бүртгэлийг устгах боломжгүй.', 'The last administrator account cannot be deleted.'), 'last_admin');
  const [settings] = await db.select({ lifecycle: schema.eventSettings.lifecycle, hold: schema.eventSettings.legalHold }).from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID));
  const [app] = await db.select({ status: schema.applications.status }).from(schema.applications).where(eq(schema.applications.userId, user.id));
  const [retained] = await db.select({ id: schema.osApplications.userId }).from(schema.osApplications)
    .where(and(eq(schema.osApplications.userId, user.id), eq(schema.osApplications.status, 'accepted'))).limit(1);
  const [finalScore] = await db.select({ id: schema.osAssignments.id }).from(schema.osAssignments)
    .where(and(eq(schema.osAssignments.judgeId, user.id), isNotNull(schema.osAssignments.lockedAt))).limit(1);
  if (retained || finalScore || (app?.status === 'accepted' && (settings?.lifecycle === 'EVENT_LIVE' || settings?.lifecycle === 'EVENT_COMPLETED')) || settings?.hold) {
    await db.insert(schema.dataRequests).values({ userId: user.id, kind: 'deletion', detail: 'self-service request during/after event' });
    await audit(db, user.id, 'account', l('Устгах хүсэлт ирүүлсэн', 'Deletion requested'), 'user', user.id);
    return { ok: true, queued: true, message: l('Эвентийн үр дүн, маргааны бүртгэлийг хамгаалах үүднээс устгах хүсэлтийг зохион байгуулагч хянана.', 'To protect results and dispute records, an organizer will review your deletion request.') };
  }
  await audit(db, user.id, 'account', l('Бүртгэл устгагдсан', 'Account deleted'), 'user', user.id);
  await db.delete(schema.users).where(eq(schema.users.id, user.id)); // cascades: profile, sessions, application, restricted data…
  return { ok: true, queued: false, message: l('Таны бүртгэл болон холбоотой мэдээлэл устлаа.', 'Your account and its data were deleted.') };
}
