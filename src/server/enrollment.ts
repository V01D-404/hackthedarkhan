// Direct enrollment (no competitive acceptance) and guardian e-consent.
//   complete application → required consents → (minor) guardian confirms by email link AND an organizer
//   independently verifies → capacity check in one locked transaction → registration + exactly one QR ticket.
// A pending guardian consent never holds a seat; the capacity check happens only at finalization.
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { l } from '@/lib/i18n/core';
import { conflict, count, lockSettings, nameOf, notify } from './action-kit';
import { enrollmentEnabled, eventApplicationsEnabled, hosted } from './access-policy';
import { audit } from './audit';
import { hashToken, newTicketToken, newToken } from './auth/password';
import { EVENT_ID, getDb, schema as s, type Db, type Tx } from './db/client';

import { noticeMail } from './email-templates';
import { env } from './env';
import { bad, HttpError } from './http';

export const policyVersion = () => process.env.HTD_CONSENT_VERSION ?? (process.env.VERCEL === '1' || process.env.HTD_HOSTED === '1' ? '' : 'TEST');

export async function approvedEnrollmentPolicies(db: Db | Tx) {
  const version = policyVersion();
  if (!version) return [];
  const texts = await db.select({
    kind: s.eventPolicies.kind, titleMn: s.eventPolicies.titleMn, titleEn: s.eventPolicies.titleEn,
    bodyMn: s.eventPolicies.bodyMn, bodyEn: s.eventPolicies.bodyEn, version: s.eventPolicies.version,
  }).from(s.eventPolicies).where(and(eq(s.eventPolicies.version, version), eq(s.eventPolicies.status, 'approved'), inArray(s.eventPolicies.kind, ['rules', 'privacy', 'guardian'])));
  return texts.length === 3 ? texts : [];
}

/**
 * Turn a complete, consented application into a registration — or explain why not. Idempotent:
 * an already accepted application returns 'already' and never gets a second ticket.
 */
export async function finalizeEnrollment(tx: Tx, applicationId: string, actorId: string): Promise<'enrolled' | 'already' | 'full' | 'consent_pending'> {
  const settings = await lockSettings(tx); // serializes every seat decision for the event
  const [app] = await tx.select().from(s.applications).where(eq(s.applications.id, applicationId));
  if (!app || app.status === 'withdrawn') throw bad(l('Бүртгэл олдсонгүй.', 'Application not found.'));
  if (app.status === 'accepted') return 'already';
  const version = policyVersion();
  if (hosted()) {
    if (!enrollmentEnabled() || !eventApplicationsEnabled(settings) || settings.lifecycle !== 'REGISTRATION_OPEN' || !settings.dateConfirmed || !settings.venueConfirmed || !(await approvedEnrollmentPolicies(tx)).length) {
      throw conflict(l('Эвентийн элсэлт одоогоор хаалттай байна.', 'Event enrollment is currently closed.'), 'closed');
    }
  }
  if (app.ageBand !== 'Open') {
    const [g] = await tx.select().from(s.consentRecords).where(and(eq(s.consentRecords.applicationId, app.id), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, version), isNull(s.consentRecords.withdrawnAt)));
    if (!g?.verifiedAt) return 'consent_pending';
  }
  const total = await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and status = 'accepted'`);
  const [track] = await tx.select().from(s.tracks).where(eq(s.tracks.id, app.trackId));
  const inTrack = await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and track_id = ${app.trackId} and status = 'accepted'`);
  if (total >= settings.capacity || !track || inTrack >= track.proposedSeats) return 'full';

  await tx.insert(s.consentRecords).values({ userId: app.userId, applicationId: app.id, kind: 'participant_rules', policyVersion: version });
  await tx.insert(s.participantTickets).values({ applicationId: app.id, token: newTicketToken() })
    .onConflictDoUpdate({ target: s.participantTickets.applicationId, set: { revokedAt: null } });
  await tx.insert(s.userRoles).values({ userId: app.userId, role: 'builder' }).onConflictDoNothing();
  await tx.update(s.applications).set({ status: 'accepted', updatedAt: new Date() }).where(eq(s.applications.id, app.id));
  await tx.insert(s.applicationStatusHistory).values({ applicationId: app.id, fromStatus: app.status, toStatus: 'accepted', actorId });
  await tx.delete(s.enrollmentDrafts).where(eq(s.enrollmentDrafts.userId, app.userId));

  // A team code from the form joins that team when it has room and matches category and age cohort.
  if (app.teamCode) {
    const [team] = await tx.select().from(s.teams).where(eq(s.teams.joinCode, app.teamCode.toUpperCase()));
    if (team && team.trackId === app.trackId && team.ageBand === app.ageBand) {
      await tx.execute(sql`select id from teams where id = ${team.id} for update`);
      const members = await count(tx, sql`select count(*)::int as n from team_memberships where team_id = ${team.id} and left_at is null`);
      const already = await count(tx, sql`select count(*)::int as n from team_memberships where application_id = ${app.id} and left_at is null`);
      if (members < settings.maxTeamSize && !already) {
        await tx.insert(s.teamMemberships).values({ teamId: team.id, applicationId: app.id });
        await audit(tx, actorId, 'team', l(`Багийн кодоор “${team.name}” багт нэгдэв`, `Joined “${team.name}” with a team code`), 'team', team.id);
      }
    }
  }
  await audit(tx, actorId, 'enroll', l('Оролцогч бүртгэгдэв.', 'Participant registered.'), 'application', app.id);
  await notify(tx, app.userId, 'enroll', l('Бүртгэл баталгаажлаа. QR тасалбар бэлэн боллоо.', 'You are registered. Your QR ticket is ready.'));
  return 'enrolled';
}

/** Create (or refresh) the guardian consent request and return a mail to send after commit. */
export async function requestGuardianConsent(tx: Tx, o: { userId: string; applicationId: string; guardianName: string; guardianContact: string; guardianEmail: string; guardianRelation: string; participantName: string }) {
  const version = policyVersion();
  const token = newToken();
  const expires = new Date(Date.now() + 14 * 86_400_000);
  const [existing] = await tx.select().from(s.consentRecords).where(and(eq(s.consentRecords.applicationId, o.applicationId), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, version), isNull(s.consentRecords.withdrawnAt)));
  if (existing?.verifiedAt) return null;
  const fields = { guardianName: o.guardianName, guardianContact: o.guardianContact, guardianEmail: o.guardianEmail, guardianRelation: o.guardianRelation, tokenHash: hashToken(token), tokenExpiresAt: expires, confirmedAt: null, confirmedName: null, method: null };
  if (existing) await tx.update(s.consentRecords).set(fields).where(eq(s.consentRecords.id, existing.id));
  else await tx.insert(s.consentRecords).values({ userId: o.userId, applicationId: o.applicationId, kind: 'guardian', policyVersion: version, ...fields });
  await audit(tx, o.userId, 'consent', l('Асран хамгаалагчид зөвшөөрлийн холбоос илгээв.', 'Guardian consent link sent.'), 'application', o.applicationId);
  const first = o.participantName.split(/\s+/)[0];
  return noticeMail(o.guardianEmail, 'mn', {
    subject: 'HACK THE DARKHAN 27 — асран хамгаалагчийн зөвшөөрөл / guardian consent',
    title: 'Асран хамгаалагчийн зөвшөөрөл',
    line: `${first} HACK THE DARKHAN 2027 хакатонд бүртгүүлэхээр хүсэлт гаргаж, таныг асран хамгаалагчаар нэрлэсэн. Нөхцөлүүдтэй танилцаад зөвшөөрөх эсэхээ шийднэ үү. (${first} named you as guardian for the HACK THE DARKHAN 2027 hackathon. Please review and decide.)`,
    button: 'Танилцаж шийдэх / Review',
    url: `${env().APP_URL}/guardian?token=${token}`,
    note: 'Холбоос 14 хоног хүчинтэй. Зохион байгуулагч тантай тусдаа холбогдож баталгаажуулна. Та хүсээгүй бол энэ имэйлийг орхино уу. Link valid 14 days; an organizer will also confirm with you separately.',
  });
}

async function byToken(token: string) {
  const db = await getDb();
  const [c] = await db.select().from(s.consentRecords).where(and(eq(s.consentRecords.tokenHash, hashToken(token)), eq(s.consentRecords.kind, 'guardian')));
  if (!c || !c.tokenExpiresAt || c.tokenExpiresAt.getTime() < Date.now()) throw new HttpError(410, l('Холбоос хүчингүй эсвэл хугацаа дууссан.', 'This link is invalid or has expired.'), 'expired_token');
  return c;
}

/** What the guardian sees: first name only, the policy version and the current state. */
export async function guardianView(token: string) {
  const c = await byToken(token);
  const db = await getDb();
  const who = await db.transaction((tx) => nameOf(tx, c.applicationId!));
  const [policy] = await db.select().from(s.eventPolicies).where(and(eq(s.eventPolicies.kind, 'guardian'), eq(s.eventPolicies.version, c.policyVersion)));
  return {
    participant: who.name.split(/\s+/)[0],
    policyVersion: c.policyVersion,
    policy: policy ? { titleMn: policy.titleMn, titleEn: policy.titleEn, bodyMn: policy.bodyMn, bodyEn: policy.bodyEn, approved: policy.status === 'approved' } : null,
    confirmed: !!c.confirmedAt,
    verified: !!c.verifiedAt,
    withdrawn: !!c.withdrawnAt,
  };
}

export async function guardianDecide(token: string, input: { decision: 'confirm' | 'withdraw'; name: string; relation: string }) {
  const linked = await byToken(token);
  const db = await getDb();
  return db.transaction(async (tx) => {
    await lockSettings(tx);
    const [c] = await tx.select().from(s.consentRecords).where(and(eq(s.consentRecords.id, linked.id), eq(s.consentRecords.tokenHash, hashToken(token))));
    if (!c) throw bad(l('Холбоос хүчингүй.', 'Invalid link.'));
    if (c.withdrawnAt) throw conflict(l('Зөвшөөрлийг аль хэдийн цуцалсан.', 'Consent was already withdrawn.'));
    if (input.decision === 'confirm') {
      if (c.confirmedAt) throw conflict(l('Зөвшөөрлөө аль хэдийн баталгаажуулсан.', 'Consent has already been confirmed.'));
      if (hosted() && (policyVersion() !== c.policyVersion || !(await approvedEnrollmentPolicies(tx)).length)) throw conflict(l('Энэ зөвшөөрлийн бодлого одоо хүчинтэй биш.', 'This consent policy is no longer active.'));
      await tx.update(s.consentRecords).set({ confirmedAt: new Date(), confirmedName: input.name, guardianRelation: input.relation, method: 'email_link' }).where(eq(s.consentRecords.id, c.id));
      await audit(tx, null, 'consent', l('Асран хамгаалагч холбоосоор зөвшөөрөв (зохион байгуулагчийн баталгаажуулалт хүлээгдэж байна).', 'Guardian confirmed by link (awaiting organizer verification).'), 'application', c.applicationId!);
      return { ok: true, message: l('Баярлалаа. Зохион байгуулагч тантай холбогдож баталгаажуулсны дараа бүртгэл дуусна.', 'Thank you. Registration completes after an organizer confirms with you.') };
    }
    // Withdrawal: the consent stops, the registration and ticket are released, the record of both stays.
    await tx.update(s.consentRecords).set({ withdrawnAt: new Date() }).where(eq(s.consentRecords.id, c.id));
    const [app] = await tx.update(s.applications).set({ status: 'withdrawn', updatedAt: new Date() }).where(eq(s.applications.id, c.applicationId!)).returning();
    await tx.update(s.participantTickets).set({ revokedAt: new Date() }).where(eq(s.participantTickets.applicationId, c.applicationId!));
    await tx.update(s.teamMemberships).set({ leftAt: new Date() }).where(and(eq(s.teamMemberships.applicationId, c.applicationId!), isNull(s.teamMemberships.leftAt)));
    if (app) {
      await tx.insert(s.applicationStatusHistory).values({ applicationId: app.id, fromStatus: 'accepted', toStatus: 'withdrawn', note: 'guardian withdrew consent' });
      await notify(tx, app.userId, 'consent', l('Асран хамгаалагч зөвшөөрлөө цуцалсан тул бүртгэл цуцлагдлаа.', 'Your guardian withdrew consent, so your registration was cancelled.'));
    }
    await audit(tx, null, 'consent', l('Асран хамгаалагч зөвшөөрлөө цуцалсан.', 'Guardian withdrew consent.'), 'application', c.applicationId!);
    return { ok: true, message: l('Зөвшөөрөл цуцлагдлаа. Бүртгэл болон тасалбар хүчингүй боллоо.', 'Consent withdrawn. The registration and ticket were cancelled.') };
  });
}


