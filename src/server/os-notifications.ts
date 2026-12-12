import {DARKHAN} from '@/lib/darkhan';
import { and, asc, eq, gt, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import type { L } from '@/lib/i18n/core';
import type { SessionUser } from './auth/session';
import { getDb, schema as s, type Tx } from './db/client';
import { emailTransport, sendEmail } from './email';

const setting = s.osNotificationPreferences;
const deliveries = s.osNoticeDeliveries;
const emailKinds = new Set(['team_invitation', 'mentorship']);

const transitions={
 submitted:'Хүсэлтийг хүлээн авлаа. Зохион байгуулагч шалгаж байна. Оролцох эрх хараахан баталгаажаагүй.',
 waitlist:'Хүлээлгийн жагсаалтад бүртгэлээ. Суудал баталгаажаагүй. Өөрчлөлт гарвал мэдэгдэнэ.',
 accepted:'Оролцох эрх баталгаажлаа. Оролцогчийн самбараас QR тасалбараа авна уу.',
};
export async function eventNotice(tx:Tx,userId:string,status:keyof typeof transitions|'sponsor',source:string){
 const messageMn=status==='sponsor'?'Түншийн шинэ мэдээ нийтлэгдлээ. Түншийн самбараа нээнэ үү.':transitions[status];
 const kind='darkhan_'+status;
 const [notice]=await tx.insert(s.notifications).values({
  id:[DARKHAN,source,userId,status].join(':'),userId,kind,messageMn,messageEn:''
 }).onConflictDoNothing().returning({id:s.notifications.id});
 if(notice)await tx.insert(deliveries).values({notificationId:notice.id});
}
export async function enqueueNotice(tx: Tx, userId: string, kind: string, message: L) {
  const [notice] = await tx.insert(s.notifications).values({
    userId, kind, messageMn: message.mn, messageEn: message.en,
  }).returning({ id: s.notifications.id });
  if (!emailKinds.has(kind)) return;
  const [prefs] = await tx.select({ optedIn: setting.email }).from(setting).where(eq(setting.userId, userId));
  if (prefs?.optedIn) await tx.insert(deliveries).values({ notificationId: notice.id }).onConflictDoNothing();
}

export async function notificationPreferences(user: SessionUser) {
  const db = await getDb();
  const [row] = await db.select({ email: setting.email }).from(setting).where(eq(setting.userId, user.id));
  return row ?? { email: false };
}

export async function updateNotificationPreferences(user: SessionUser, email: boolean) {
  const db = await getDb();
  await db.insert(setting).values({ userId: user.id, email }).onConflictDoUpdate({
    target: setting.userId, set: { email, updatedAt: new Date() },
  });
  return { email };
}

type DeliveryState = typeof deliveries.$inferSelect.state;
const MAX_ATTEMPTS = 5;
const LEASE_MS = 120_000;
const RESEND_RETRY_WINDOW_MS = 22 * 3_600_000;

export function nextDelivery(state: { attempts: number; expiresAt: Date }, outcome: 'sent' | 'rejected' | 'retry' | 'uncertain', now: Date) {
  const retryDelay = 30_000 * Math.pow(2, Math.max(0, state.attempts - 1));
  const nextAttemptAt = new Date(now.getTime() + retryDelay);
  const retry = outcome === 'retry' && state.attempts < MAX_ATTEMPTS && nextAttemptAt < state.expiresAt;
  const next: DeliveryState = retry ? 'queued'
    : outcome === 'sent' ? 'sent' : outcome === 'uncertain' ? 'uncertain' : 'failed';
  return { state: next, nextAttemptAt };
}

async function claim(transport: 'smtp' | 'resend', now: Date) {
  const db = await getDb();
  return db.transaction(async tx => {
    await tx.update(deliveries).set({ state: 'failed', lastOutcome: 'expired' })
      .where(and(eq(deliveries.state, 'queued'), lte(deliveries.expiresAt, now)));
    // Never reclaim a possibly sent SMTP message. Resend retries reuse the provider idempotency key.
    await tx.update(deliveries).set({ state: 'uncertain', leaseToken: null, lockedUntil: null, lastOutcome: 'lease_expired' })
      .where(and(eq(deliveries.state, 'sending'), lte(deliveries.lockedUntil, now),
        or(eq(deliveries.transport, 'smtp'), lte(deliveries.expiresAt, now), eq(deliveries.attempts, MAX_ATTEMPTS))));
    const [job] = await tx.select().from(deliveries).where(and(
      gt(deliveries.expiresAt, now), lt(deliveries.attempts, MAX_ATTEMPTS),
      or(eq(deliveries.transport, transport), isNull(deliveries.transport)),
      or(and(eq(deliveries.state, 'queued'), lte(deliveries.nextAttemptAt, now)),
        and(eq(deliveries.state, 'sending'), eq(deliveries.transport, 'resend'), lte(deliveries.lockedUntil, now))),
    )).orderBy(asc(deliveries.nextAttemptAt), asc(deliveries.notificationId)).limit(1).for('update', { skipLocked: true });
    if (!job) return null;
    const leaseToken = crypto.randomUUID();
    const [locked] = await tx.update(deliveries).set({
      state: 'sending', transport, leaseToken, lockedUntil: new Date(now.getTime() + LEASE_MS),
      attempts: job.attempts + 1,
    }).where(eq(deliveries.notificationId, job.notificationId)).returning();
    return locked;
  });
}

export async function deliverNotifications(transport=emailTransport(),send:typeof sendEmail=sendEmail) {
  if (transport === 'none') return { processed: 0, transport };
  const db = await getDb();
  const started = Date.now();
  let processed = 0;
  while (processed < 3 && Date.now() - started < 14_000) {
    const job = await claim(transport, new Date());
    if (!job) break;
    const [recipient] = await db.select({ id:s.users.id,kind:s.notifications.kind,email: s.users.email, mn: s.notifications.messageMn, en: s.notifications.messageEn })
      .from(s.notifications).innerJoin(s.users, eq(s.notifications.userId, s.users.id))
      .leftJoin(setting, eq(s.users.id, setting.userId))
      .where(and(eq(s.notifications.id, job.notificationId), or(eq(setting.email,true),eq(s.notifications.kind,'darkhan_sponsor'),eq(s.notifications.kind,'darkhan_submitted'),eq(s.notifications.kind,'darkhan_waitlist'),eq(s.notifications.kind,'darkhan_accepted')), isNotNull(s.users.emailVerifiedAt), isNull(s.users.disabledAt)));
    const key = and(eq(deliveries.notificationId, job.notificationId), eq(deliveries.leaseToken, job.leaseToken!));
    let text=recipient?.mn;
    let eligible=!!recipient;
    if(recipient?.kind==='darkhan_sponsor'){
      const [active]=await db.select({id:s.osBadges.userId}).from(s.osBadges)
       .innerJoin(s.scopedRoleGrants,eq(s.osBadges.userId,s.scopedRoleGrants.userId))
       .where(and(eq(s.osBadges.eventId,DARKHAN),eq(s.osBadges.userId,recipient.id),eq(s.osBadges.sponsorEmail,true),eq(s.scopedRoleGrants.eventId,DARKHAN),eq(s.scopedRoleGrants.role,'sponsor')));
      const [post]=await db.select().from(s.osBriefings).where(and(eq(s.osBriefings.eventId,DARKHAN),eq(s.osBriefings.id,job.notificationId.split(':')[1])));
      eligible=!!active&&!!post;
      if(eligible)text=post.body;
    }else if(recipient?.kind.startsWith('darkhan_')){
      const [app]=await db.select({status:s.osApplications.status,verified:s.osApplications.verifiedAt}).from(s.osApplications).where(and(eq(s.osApplications.eventId,DARKHAN),eq(s.osApplications.userId,recipient.id)));
      eligible=!!app&&recipient.kind==='darkhan_'+app.status&&(app.status!=='accepted'||!!app.verified);
    }
    if (!eligible) {
      await db.update(deliveries).set({ state: 'skipped', lockedUntil: null, leaseToken: null, lastOutcome: 'recipient_ineligible' }).where(key);
    } else {
      const expiry = { attempts: job.attempts, expiresAt: new Date(Math.min(job.expiresAt.getTime(),
        job.createdAt.getTime() + RESEND_RETRY_WINDOW_MS)) };
      const result = await send({
        to: recipient.email, subject: 'Hack the Darkhan · Мэдэгдэл', text: recipient.en?text + '\n\n' + recipient.en:text,
      }, { idempotencyKey: 'htd-notice-' + job.notificationId, transport });
      const outcome = result.outcome ?? (result.sent ? 'sent' : 'uncertain');
      const next = nextDelivery(expiry, outcome, new Date());
      await db.update(deliveries).set({ ...next, lockedUntil: null, leaseToken: null, lastOutcome: outcome,
        sentAt: result.sent ? new Date() : null }).where(key);
    }
    processed++;
  }
  return { processed, transport };
}
