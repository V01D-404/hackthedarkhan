// Accounts: open sign-up with email verification, sign-in with lockout, resend with a cooldown,
// password recovery, profile. Creating an account needs no code and no organizer approval; applying to
// the hackathon is a separate, lifecycle-gated workflow (see actions.ts). All inputs are validated with Zod.
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { l } from '@/lib/i18n/core';
import { assertAccountCreation, hosted } from './access-policy';
import { audit } from './audit';
import { hashPassword, hashToken, newToken, verifyPassword } from './auth/password';
import { createSession, destroyAllSessions } from './auth/session';
import { getDb, schema } from './db/client';
import { emailTransport, sendEmail } from './email';
import { resetMail, verificationMail } from './email-templates';
import { env } from './env';
import { bad, forbidden, HttpError } from './http';
import { rateLimit } from './rate-limit';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(10).max(200);
export const nameSchema = z.string().trim().min(2).max(40);
const tokenString = z.string().min(20).max(200);

export const registerSchema = z.object({ email: emailSchema, password: passwordSchema, displayName: nameSchema, locale: z.enum(['mn', 'en']).default('mn') });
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
export async function register(input: z.infer<typeof registerSchema>) {
  assertAccountCreation();
  if (hosted() && emailTransport() === 'none') throw deliveryError();
  const db = await getDb();
  const [existing] = await db.select({ id: schema.users.id, verified: schema.users.emailVerifiedAt, disabled: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, input.email));
  if (!existing) {
    const passwordHash = await hashPassword(input.password);
    const userId = await db.transaction(async (tx) => {
      const [u] = await tx.insert(schema.users).values({ email: input.email, passwordHash }).returning({ id: schema.users.id });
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
  return { ok: true, message: l('Нэвтэрлээ.', 'Signed in.') };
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

export async function forgotPassword(email: string) {
  const db = await getDb();
  const [u] = await db.select({ id: schema.users.id, disabled: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, email));
  if (u && !u.disabled) {
    const token = await issueToken(u.id, 'reset_password', 60);
    await sendEmail(resetMail(email, `${env().APP_URL}/reset?token=${token}`, await localeOf(u.id)));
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
