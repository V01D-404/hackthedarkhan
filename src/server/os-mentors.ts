import {DARKHAN} from '@/lib/darkhan';
import {activeMentor} from './darkhan-mentors';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, ne } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { mentorActionInput, mentorBookingInput, mentorProfileInput, mentorSlotInput } from '@/lib/os-contract';
import { enqueueNotice } from './os-notifications';
import { EVENT_ID, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { can, resolveScope, type Actor } from './os-access';

const slots = s.osMentorSlots;
const overlap = () => new HttpError(409, l('Цаг давхцаж байна.', 'The time overlaps an existing slot.'), 'schedule_conflict');
const stateError = () => new HttpError(409, l('Захиалгын төлөв тохирохгүй байна.', 'The booking is in a different state.'), 'booking_state');
const active = ['available', 'requested', 'confirmed'] as const;
const requested = ['requested', 'confirmed'] as const;

async function scope(tx: Tx, eventId: string) {
  if (eventId === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id: eventId });
}

function mentorEligible(mentorId: string | typeof slots.mentorId | typeof s.osMentors.mentorId, eventId: string) {
  return and(eq(s.scopedRoleGrants.userId, mentorId), eq(s.scopedRoleGrants.eventId, eventId),
    eq(s.scopedRoleGrants.role, 'mentor'), isNotNull(s.users.emailVerifiedAt),
    isNotNull(s.users.totpEnabledAt), isNull(s.users.disabledAt));
}

async function isMentor(tx: Tx, actor: Actor, eventId: string) {
  if(eventId===DARKHAN)return activeMentor(tx,actor);
  return actor.mfa && !!(await tx.select({ id: s.users.id }).from(s.scopedRoleGrants)
    .innerJoin(s.users, eq(s.scopedRoleGrants.userId, s.users.id)).where(mentorEligible(actor.id, eventId)).limit(1))[0];
}

async function captainTeam(tx: Tx, actor: Actor, eventId: string) {
  const [row] = await tx.select({ id: s.osTeams.id }).from(s.osTeams)
    .innerJoin(s.osTeamMembers, and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.teamId, s.osTeams.id),
      eq(s.osTeamMembers.userId, actor.id)))
    .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, eventId), eq(s.osApplications.userId, actor.id),
      eq(s.osApplications.status, 'accepted')))
    .where(and(eq(s.osTeams.eventId, eventId), eq(s.osTeams.captainId, actor.id)));
  return row?.id ?? null;
}

async function teamLock(tx: Tx, eventId: string) {
  await tx.select({ id: s.eventSettings.eventId }).from(s.eventSettings).where(eq(s.eventSettings.eventId, eventId)).for('update');
}

const summary = { id: slots.id, teamId: slots.teamId, mentorId: slots.mentorId, requestedBy: slots.requestedBy,
  startsAt: slots.startsAt, endsAt: slots.endsAt, state: slots.state };

export async function mentorProfiles(tx: Tx, actor: Actor, eventId: string) {
  const context = await scope(tx, eventId);
  if (!can(actor, 'event.read', context) && !await captainTeam(tx, actor, eventId)) throw forbidden();
  return tx.select({ mentorId: s.osMentors.mentorId, displayName: s.userProfiles.displayName,
    expertise: s.osMentors.expertise, bio: s.osMentors.bio }).from(s.osMentors)
    .innerJoin(s.users, eq(s.osMentors.mentorId, s.users.id))
    .innerJoin(s.scopedRoleGrants, mentorEligible(s.osMentors.mentorId, eventId))
    .leftJoin(s.userProfiles, eq(s.osMentors.mentorId, s.userProfiles.userId))
    .where(eq(s.osMentors.eventId, eventId)).orderBy(asc(s.osMentors.mentorId)).limit(100);
}

export async function saveMentorProfile(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof mentorProfileInput>) {
  await scope(tx, eventId);
  if (!await isMentor(tx, actor, eventId)) throw forbidden();
  const [row] = await tx.insert(s.osMentors).values({ ...input, eventId, mentorId: actor.id })
    .onConflictDoUpdate({ target: [s.osMentors.eventId, s.osMentors.mentorId], set: input }).returning();
  return row;
}

export async function availability(tx: Tx, actor: Actor, eventId: string) {
  const context = await scope(tx, eventId);
  if (!can(actor, 'event.read', context) && !await captainTeam(tx, actor, eventId)) throw forbidden();
  return tx.select({ id: slots.id, mentorId: slots.mentorId, startsAt: slots.startsAt, endsAt: slots.endsAt })
    .from(slots).innerJoin(s.users, eq(s.users.id, slots.mentorId))
    .innerJoin(s.scopedRoleGrants, mentorEligible(slots.mentorId, eventId))
    .where(and(eq(slots.eventId, eventId), eq(slots.state, 'available'), gt(slots.startsAt, new Date())))
    .orderBy(asc(slots.startsAt), asc(slots.id)).limit(100);
}

export async function addSlot(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof mentorSlotInput>) {
  const context = await scope(tx, eventId);
  if (!await isMentor(tx, actor, eventId)) throw forbidden();
  const [profile] = await tx.select().from(s.osMentors)
    .where(and(eq(s.osMentors.eventId, eventId), eq(s.osMentors.mentorId, actor.id)));
  if (!profile) throw notFound();
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  const duration = endsAt.getTime() - startsAt.getTime();
  if (startsAt <= new Date() || duration < 10 * 60_000 || duration > 180 * 60_000) {
    throw bad(l('Уулзалтын цагийг шалгана уу.', 'Choose a future slot lasting 10 to 180 minutes.'), 'slot_time');
  }
  const [busy] = await tx.select({ id: slots.id }).from(slots).where(and(eq(slots.mentorId, actor.id),
    inArray(slots.state, active), lt(slots.startsAt, endsAt), gt(slots.endsAt, startsAt))).limit(1);
  if (busy) throw overlap();
  const [row] = await tx.insert(slots).values({ eventId, mentorId: actor.id, startsAt, endsAt }).returning(summary);
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: 'mentor_slot_created', subject: row.id });
  return row;
}

export async function requestBooking(tx: Tx, actor: Actor, eventId: string, input: z.infer<typeof mentorBookingInput>) {
  const context = await scope(tx, eventId);
  await teamLock(tx, eventId);
  const teamId = await captainTeam(tx, actor, eventId);
  if (!teamId || input.mentorId === actor.id) throw forbidden();
  const [slot] = await tx.select({ start: slots.startsAt, end: slots.endsAt, state: slots.state, teamId: slots.teamId })
    .from(slots).innerJoin(s.users, eq(s.users.id, slots.mentorId))
    .innerJoin(s.scopedRoleGrants, mentorEligible(slots.mentorId, eventId))
    .where(and(eq(slots.id, input.slotId), eq(slots.eventId, eventId), eq(slots.mentorId, input.mentorId)));
  if (!slot) throw notFound();
  if (slot.state !== 'available' || slot.start <= new Date()) throw stateError();
  const [busy] = await tx.select({ id: slots.id }).from(slots).where(and(eq(slots.eventId, eventId), eq(slots.teamId, teamId),
    inArray(slots.state, requested), lt(slots.startsAt, slot.end), gt(slots.endsAt, slot.start))).limit(1);
  if (busy) throw overlap();
  const [row] = await tx.update(slots).set({ state: 'requested', teamId, requestedBy: actor.id, topic: input.topic, updatedAt: new Date() })
    .where(and(eq(slots.id, input.slotId), eq(slots.state, 'available'))).returning(summary);
  if (!row) throw stateError();
  await enqueueNotice(tx, input.mentorId, 'mentorship', l('Менторын уулзалтын хүсэлт ирсэн.', 'A team requested a mentorship session.'));
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: 'mentor_requested', subject: row.id });
  return row;
}

export async function mentorQueue(tx: Tx, actor: Actor, eventId: string) {
  const context = await scope(tx, eventId);
  const mentor = await isMentor(tx, actor, eventId);
  const teamId = await captainTeam(tx, actor, eventId);
  if (can(actor, 'mentor.manage', context)) {
    return tx.select(summary).from(slots).where(and(eq(slots.eventId, eventId), ne(slots.state, 'available')))
      .orderBy(asc(slots.startsAt), asc(slots.id)).limit(100);
  }
  if (!mentor && !teamId) throw forbidden();
  return tx.select({ ...summary, topic: slots.topic, note: slots.note, feedback: slots.feedback }).from(slots)
    .where(and(eq(slots.eventId, eventId), mentor ? eq(slots.mentorId, actor.id) : eq(slots.teamId, teamId!)))
    .orderBy(asc(slots.startsAt), asc(slots.id)).limit(100);
}

export async function updateBooking(tx: Tx, actor: Actor, eventId: string, data: z.infer<typeof mentorActionInput>) {
  const context = await scope(tx, eventId);
  await teamLock(tx, eventId);
  const key = and(eq(slots.id, data.slotId), eq(slots.eventId, eventId));
  const [slot] = await tx.select().from(slots).where(key).for('update');
  if (!slot) throw notFound();
  const mentor = slot.mentorId === actor.id && await isMentor(tx, actor, eventId);
  const captain = slot.teamId !== null && slot.teamId === await captainTeam(tx, actor, eventId);
  const manager = can(actor, 'mentor.manage', context);
  let patch: Partial<typeof slots.$inferInsert>;
  if (data.action === 'confirm') {
    if (!mentor) throw forbidden();
    if (slot.state !== 'requested' || slot.startsAt <= new Date()) throw stateError();
    const [owner] = await tx.select({ id: s.osTeams.captainId }).from(s.osTeams).where(eq(s.osTeams.id, slot.teamId!));
    if (!owner?.id) throw stateError();
    patch = { state: 'confirmed' };
  } else if (data.action === 'complete') {
    if (!mentor) throw forbidden();
    if (slot.state !== 'confirmed' || slot.startsAt > new Date()) throw stateError();
    patch = { state: 'completed', note: data.note };
  } else if (data.action === 'feedback') {
    if (!captain) throw forbidden();
    if (slot.state !== 'completed' || slot.feedback !== null) throw stateError();
    patch = { feedback: data.feedback };
  } else {
    if (!mentor && !captain && !manager) throw forbidden();
    if (!active.some(status => slot.state === status)) throw stateError();
    patch = { state: 'cancelled' };
  }
  const [row] = await tx.update(slots).set({ ...patch, updatedAt: new Date() }).where(key).returning(summary);
  const recipient = mentor ? slot.requestedBy : slot.mentorId;
  if (recipient && recipient !== actor.id) await enqueueNotice(tx, recipient, 'mentorship',
    l('Менторын уулзалт шинэчлэгдсэн.', 'A mentorship booking was updated.'));
  await tx.insert(s.osAudit).values({ ...context, actorId: actor.id, action: 'mentor_' + data.action, subject: row.id });
  return row;
}
