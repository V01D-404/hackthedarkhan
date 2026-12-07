import { expect, test } from '@playwright/test';
import { and, eq } from 'drizzle-orm';
import type { SessionUser } from '../../src/server/auth/session';
import { answerInvite, createTeam, invite, readProject, saveProject, saveTask, submissionSettings, submitProject } from '../../src/server/os-projects';
import { issueCertificate, liveEvent, myTicket, scanTicket, setEventPhase, verifyCertificate } from '../../src/server/os-live';
import { addSlot, availability, mentorQueue, requestBooking, saveMentorProfile, updateBooking } from '../../src/server/os-mentors';
import { assignJudge, correct, createRound, judgeWork, publicResults, score, transitionRound } from '../../src/server/os-judging';
import { chatAccess, chatPresence, createChannel, listMessages, markChatRead, moderate, publishPresence, react, report, reports, sendMessage, setTrackAccess } from '../../src/server/os-chat';
import { readStage, updateStage } from '../../src/server/os-stage';
import { setIncident, statusOverview } from '../../src/server/os-status';
import { getDb, schema as s } from '../../src/server/db/client';
import { applicationForReview, publicForm, reviewApplication, submitApplication, updateForm } from '../../src/server/os-enrollment';
import { changeGrant, createEvent, createOrganization, listEvents, listGrants, withActor } from '../../src/server/os-management';

test('scoped authority, form approval, capacity and revocation use current database state', async () => {
  const old = process.env.HTD_OWNER_EMAIL;
  const gate = process.env.HTD_ENROLLMENT;
  process.env.HTD_OWNER_EMAIL = 'founder@os-fixture.test';
  process.env.HTD_ENROLLMENT = 'local-test';
  process.env.PGLITE_DIR = 'memory://';
  try {
    const db = await getDb();
    async function identity(key: string, mfa: boolean): Promise<SessionUser> {
      const email = key + '@os-fixture.test';
      const enabled = new Date(Date.now() - 60_000);
      const [u] = await db.insert(s.users).values({
        email, passwordHash: 'fixture', emailVerifiedAt: enabled, totpEnabledAt: enabled,
      }).returning();
      const sessionId = await session(u.id, mfa);
      // The scoped checks use DB facts, even if a caller passes stale legacy role flags.
      return { id: u.id, sessionId, email, displayName: key, emailVerified: true, roles: ['admin'], isFixture: true,
        mfa: { enabled: true, passed: mfa, staffPending: false } };
    }

    async function session(userId: string, mfa: boolean) {
      const [row] = await db.insert(s.sessions).values({
        userId, tokenHash: crypto.randomUUID(), expiresAt: new Date(Date.now() + 300_000), mfaAt: mfa ? new Date() : null,
      }).returning();
      return row.id;
    }

    const founder = await identity('founder', true);
    const admin = await identity('scoped-admin', true);
    const judge = await identity('judge', true);
    const first = await identity('first', false);
    const second = await identity('second', false);
    await db.insert(s.userRoles).values({ userId: founder.id, role: 'admin', staffAuthorized: true });
    const orgA = await withActor(founder, (tx, a) => createOrganization(tx, a, { slug: 'test-org-a', name: 'Test A' }));
    const orgB = await withActor(founder, (tx, a) => createOrganization(tx, a, { slug: 'test-org-b', name: 'Test B' }));
    const eventA = await withActor(founder, (tx, a) => createEvent(tx, a, {
      slug: 'test-event-a', name: 'Test event A', capacity: 1, organizationId: orgA.id,
    }));
    const eventB = await withActor(founder, (tx, a) => createEvent(tx, a, {
      slug: 'test-event-b', name: 'Test event B', capacity: 2, organizationId: orgB.id,
    }));
    const adminGrant = { scope: { kind: 'organization', id: orgA.id } as const, userId: admin.id, role: 'admin' as const };
    expect(await withActor(founder, (tx, a) => changeGrant(tx, a, adminGrant, 'grant'), admin.id)).toEqual({ changed: true });
    await expect(withActor(admin, listEvents)).rejects.toMatchObject({ status: 401 });
    admin.sessionId = await session(admin.id, false);
    expect(await withActor(admin, listEvents)).toEqual([]);
    admin.sessionId = await session(admin.id, true);
    expect((await withActor(admin, listEvents)).map(e => e.id)).toEqual([eventA.id]);

    const judgeGrant = { scope: { kind: 'event', id: eventA.id } as const, userId: judge.id, role: 'judge' as const };
    await expect(withActor(admin, (tx, a) => changeGrant(tx, a, { ...judgeGrant, role: 'super_admin' }, 'grant'), judge.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(withActor(admin, (tx, a) => changeGrant(tx, a, {
      ...judgeGrant, scope: { kind: 'event', id: eventB.id },
    }, 'grant'), judge.id)).rejects.toMatchObject({ status: 403 });
    const retries = await Promise.all([
      withActor(admin, (tx, a) => changeGrant(tx, a, judgeGrant, 'grant'), judge.id),
      withActor(admin, (tx, a) => changeGrant(tx, a, judgeGrant, 'grant'), judge.id),
    ]);
    expect(retries.filter(x => x.changed)).toHaveLength(1);
    judge.sessionId = await session(judge.id, true);
    expect((await withActor(judge, listEvents)).map(e => e.id)).toEqual([eventA.id]);
    await expect(withActor(judge, (tx, a) => listGrants(tx, a, judgeGrant.scope))).rejects.toMatchObject({ status: 403 });

    const form = { expectedRevision: 0, questions: [{ id: 'track', label: 'Track', required: true, options: ['A', 'B'] }],
      policyVersion: 'fixture-v1', policy: 'Synthetic fixture policy', open: true };
    await expect(withActor(admin, (tx, a) => updateForm(tx, a, eventA.id, form))).rejects.toMatchObject({ status: 403 });
    await expect(publicForm(eventA.id)).rejects.toMatchObject({ status: 404 });
    const phase = (eventId: string, phase: Parameters<typeof setEventPhase>[3]['phase']) =>
      withActor(founder, (tx, a) => setEventPhase(tx, a, eventId, { phase, countdownTo: null }));
    expect((await withActor(founder, (tx, a) => updateForm(tx, a, eventA.id, form))).revision).toBe(1);
    await phase(eventA.id, 'INTERNAL_TESTING');
    await phase(eventA.id, 'REGISTRATION_OPEN');
    await expect(withActor(founder, (tx, a) => updateForm(tx, a, eventA.id, form))).rejects.toMatchObject({ code: 'stale_revision' });
    const response = { revision: 1, acceptedPolicy: true, adult: true, answers: { track: 'A' } } as const;
    await expect(withActor(first, (tx, a) => submitApplication(tx, a, eventA.id, { ...response, answers: { track: 'C' } })))
      .rejects.toMatchObject({ status: 400 });
    for (const user of [first, second]) {
      expect((await withActor(user, (tx, a) => submitApplication(tx, a, eventA.id, response))).status).toBe('submitted');
    }
    await expect(withActor(judge, (tx, a) => applicationForReview(tx, a, eventA.id, first.id))).rejects.toMatchObject({ status: 403 });
    await expect(withActor(admin, (tx, a) => applicationForReview(tx, a, eventB.id, first.id))).rejects.toMatchObject({ status: 403 });
    const reviews = await Promise.allSettled([first, second].map(target => withActor(admin, (tx, a) =>
      reviewApplication(tx, a, eventA.id, { userId: target.id, status: 'accepted' }))));
    expect(reviews.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(reviews.find(x => x.status === 'rejected')).toMatchObject({ reason: { code: 'capacity_full' } });

    // Use a second organization to prove that team and judging resources stay within the event boundary.
    await withActor(founder, (tx, a) => updateForm(tx, a, eventB.id, form));
    await phase(eventB.id, 'INTERNAL_TESTING');
    await phase(eventB.id, 'REGISTRATION_OPEN');
    for (const user of [first, second]) {
      await withActor(user, (tx, a) => submitApplication(tx, a, eventB.id, response));
      await withActor(founder, (tx, a) => reviewApplication(tx, a, eventB.id, { userId: user.id, status: 'accepted' }));
    }
    const team = await withActor(first, (tx, a) => createTeam(tx, a, eventB.id, { name: 'Scoped team', recruiting: true }));
    const invitation = await withActor(first, (tx, a) => invite(tx, a, eventB.id, { teamId: team.id, userId: second.id }));
    await expect(withActor(first, (tx, a) => answerInvite(tx, a, eventB.id, { invitationId: invitation.id, accept: true }))).rejects.toMatchObject({ status: 404 });
    const accepted = await Promise.all([1, 2].map(() => withActor(second, (tx, a) =>
      answerInvite(tx, a, eventB.id, { invitationId: invitation.id, accept: true }))));
    expect(accepted).toEqual([{ state: 'accepted' }, { state: 'accepted' }]);
    const draft = await withActor(first, (tx, a) => saveProject(tx, a, eventB.id, { title: 'Fixture submission', summary: 'Draft', expectedRevision: 0 }));
    expect((await withActor(second, (tx, a) => readProject(tx, a, eventB.id)))?.id).toBe(draft.id);
    await expect(withActor(admin, (tx, a) => readProject(tx, a, eventB.id))).rejects.toMatchObject({ status: 403 });
    expect((await withActor(first, (tx, a) => saveTask(tx, a, eventB.id, { title: 'Demo', kind: 'milestone', complete: false }))).projectId).toBe(draft.id);
    await expect(withActor(first, (tx, a) => submitProject(tx, a, eventB.id, 1))).rejects.toMatchObject({ code: 'submissions_closed' });
    await withActor(founder, (tx, a) => submissionSettings(tx, a, eventB.id, { enabled: true, locked: false, deadline: null }));
    const [version1, replay] = await Promise.all([first, second].map(actor => withActor(actor, (tx, a) => submitProject(tx, a, eventB.id, 1))));
    expect(version1.id).toBe(replay.id);
    await withActor(first, (tx, a) => saveProject(tx, a, eventB.id, { title: 'New draft', summary: 'New', expectedRevision: 1 }));

    const scopedJudge = await identity('scoped-judge', true);
    await withActor(founder, (tx, a) => changeGrant(tx, a, {
      ...judgeGrant, userId: scopedJudge.id, scope: { kind: 'event', id: eventB.id },
    }, 'grant'), scopedJudge.id);
    scopedJudge.sessionId = await session(scopedJudge.id, true);
    const round = await withActor(founder, (tx, a) => createRound(tx, a, eventB.id, {
      name: 'Final', minimumJudges: 1, criteria: [{ key: 'demo', label: 'Demo', weight: 100 }],
    }));
    await expect(publicResults(eventB.id, round.id)).rejects.toMatchObject({ status: 404 });
    const assignment = await withActor(founder, (tx, a) => assignJudge(tx, a, eventB.id, {
      judgeId: scopedJudge.id, roundId: round.id, submissionId: version1.id,
    }), scopedJudge.id);
    await withActor(founder, (tx, a) => transitionRound(tx, a, eventB.id, { roundId: round.id, state: 'open' }));
    const rating = { assignmentId: assignment.id, values: { demo: 8 }, note: 'Private score note', finalize: true };
    await expect(withActor(judge, (tx, a) => score(tx, a, eventB.id, rating))).rejects.toMatchObject({ status: 403 });
    await expect(withActor(founder, (tx, a) => transitionRound(tx, a, eventB.id, { roundId: round.id, state: 'published' })))
      .rejects.toMatchObject({ code: 'evaluation_pending' });
    await withActor(scopedJudge, (tx, a) => score(tx, a, eventB.id, rating));
    await expect(withActor(scopedJudge, (tx, a) => score(tx, a, eventB.id, rating))).rejects.toMatchObject({ status: 409 });
    await withActor(founder, (tx, a) => correct(tx, a, eventB.id, { assignmentId: assignment.id, reason: 'Fixture recheck' }));
    await withActor(scopedJudge, (tx, a) => score(tx, a, eventB.id, { ...rating, values: { demo: 9 } }));
    expect((await withActor(scopedJudge, (tx, a) => judgeWork(tx, a, eventB.id, round.id)))[0].note).toBe(rating.note);
    await withActor(founder, (tx, a) => transitionRound(tx, a, eventB.id, { roundId: round.id, state: 'published' }));
    expect((await publicResults(eventB.id, round.id)).results).toEqual([{
      rank: 1, score: 9000, projectId: draft.id, title: 'Fixture submission', evaluations: 1,
    }]);

    const mentor = await identity('mentor', true);
    const mentorGrant = { scope: { kind: 'event', id: eventB.id } as const, userId: mentor.id, role: 'mentor' as const };
    await withActor(founder, (tx, a) => changeGrant(tx, a, mentorGrant, 'grant'), mentor.id);
    mentor.sessionId = await session(mentor.id, true);
    await withActor(mentor, (tx, a) => saveMentorProfile(tx, a, eventB.id, { bio: 'Synthetic mentor', expertise: ['AI'] }));
    const slotInput = { startsAt: new Date(Date.now() + 3_600_000).toISOString(), endsAt: new Date(Date.now() + 5_400_000).toISOString() };
    const openSlots = await Promise.allSettled([1, 2].map(() => withActor(mentor,
      (tx, a) => addSlot(tx, a, eventB.id, slotInput), mentor.id)));
    expect(openSlots.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(openSlots.find(x => x.status === 'rejected')).toMatchObject({ reason: { code: 'schedule_conflict' } });
    const [slot] = await withActor(first, (tx, a) => availability(tx, a, eventB.id));
    const booking = { slotId: slot.id, mentorId: mentor.id, topic: 'Fixture session' };
    await expect(withActor(second, (tx, a) => requestBooking(tx, a, eventB.id, booking), mentor.id)).rejects.toMatchObject({ status: 403 });
    const requests = await Promise.allSettled([1, 2].map(() => withActor(first,
      (tx, a) => requestBooking(tx, a, eventB.id, booking), mentor.id)));
    expect(requests.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(requests.find(x => x.status === 'rejected')).toMatchObject({ reason: { code: 'booking_state' } });
    await expect(withActor(first, (tx, a) => updateBooking(tx, a, eventB.id, { slotId: slot.id, action: 'confirm' })))
      .rejects.toMatchObject({ status: 403 });
    expect((await withActor(mentor, (tx, a) => updateBooking(tx, a, eventB.id, { slotId: slot.id, action: 'confirm' }))).state).toBe('confirmed');
    await db.update(s.osMentorSlots).set({ startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() - 600_000) })
      .where(eq(s.osMentorSlots.id, slot.id));
    expect((await withActor(mentor, (tx, a) => updateBooking(tx, a, eventB.id, {
      slotId: slot.id, action: 'complete', note: 'Private session notes',
    }))).state).toBe('completed');
    await withActor(first, (tx, a) => updateBooking(tx, a, eventB.id, { slotId: slot.id, action: 'feedback', feedback: 'Fixture feedback' }));
    expect((await withActor(mentor, (tx, a) => mentorQueue(tx, a, eventB.id)))[0]).toMatchObject({ feedback: 'Fixture feedback' });
    expect((await withActor(founder, (tx, a) => mentorQueue(tx, a, eventB.id)))[0]).not.toHaveProperty('note');
    await expect(withActor(admin, (tx, a) => mentorQueue(tx, a, eventB.id))).rejects.toMatchObject({ status: 403 });

    const privateRoom = await withActor(first, (tx, a) => createChannel(tx, a, {
      kind: 'team', eventId: eventB.id, teamId: team.id, slug: 'team-room', name: 'Team room',
    }));
    await expect(withActor(scopedJudge, (tx, a) => chatAccess(tx, a, privateRoom.id))).rejects.toMatchObject({ status: 404 });
    await expect(withActor(founder, (tx, a) => chatAccess(tx, a, privateRoom.id))).rejects.toMatchObject({ status: 404 });
    const original = await withActor(first, (tx, a) => sendMessage(tx, a, {
      channelId: privateRoom.id, text: 'Fixture message', mentions: [second.id],
    }));
    await expect(withActor(first, (tx, a) => sendMessage(tx, a, {
      channelId: privateRoom.id, text: 'Cross-channel mention', mentions: [scopedJudge.id],
    }))).rejects.toMatchObject({ status: 400 });
    const responseMessage = await withActor(second, (tx, a) => sendMessage(tx, a, {
      channelId: privateRoom.id, text: 'Fixture reply', replyTo: original.id, mentions: [],
    }));
    await withActor(second, (tx, a) => react(tx, a, { channelId: privateRoom.id, messageId: original.id, reaction: 'thanks', active: true }));
    const privateHistory = await withActor(second, (tx, a) => listMessages(tx, a, privateRoom.id));
    expect(privateHistory.items[0].reactions).toEqual([expect.objectContaining({ reaction: 'thanks', count: 1, reacted: true })]);
    expect(privateHistory.items[1].replyTo).toBe(original.id);
    expect(privateHistory.unread).toBe(1);
    await withActor(second, (tx, a) => markChatRead(tx, a, privateRoom.id, responseMessage.id));
    expect((await withActor(second, (tx, a) => listMessages(tx, a, privateRoom.id))).unread).toBe(0);
    await withActor(first, (tx, a) => publishPresence(tx, a, privateRoom.id, true));
    expect(await withActor(second, (tx, a) => chatPresence(tx, a, privateRoom.id)))
      .toEqual([expect.objectContaining({ id: first.id, typing: true })]);
    await withActor(second, (tx, a) => report(tx, a, { channelId: privateRoom.id, messageId: original.id, reason: 'spam' }));
    const queue = await withActor(founder, (tx, a) => reports(tx, a, privateRoom.id));
    expect(queue).toHaveLength(1);
    await withActor(founder, (tx, a) => moderate(tx, a, { channelId: privateRoom.id, action: 'hide', messageId: original.id }));
    expect((await withActor(second, (tx, a) => listMessages(tx, a, privateRoom.id))).items.map(row => row.id)).toEqual([responseMessage.id]);
    await withActor(founder, (tx, a) => moderate(tx, a, { channelId: privateRoom.id, action: 'mute', userId: second.id, minutes: 10 }));
    await expect(withActor(second, (tx, a) => sendMessage(tx, a, { channelId: privateRoom.id, text: 'Muted', mentions: [] })))
      .rejects.toMatchObject({ code: 'chat_muted' });
    const track = await withActor(founder, (tx, a) => createChannel(tx, a, { kind: 'track', eventId: eventB.id, slug: 'track-1', name: 'Track 1' }));
    await withActor(founder, (tx, a) => setTrackAccess(tx, a, { channelId: track.id, userId: second.id, allow: true }));
    expect((await withActor(second, (tx, a) => chatAccess(tx, a, track.id))).channel.id).toBe(track.id);
    await withActor(founder, (tx, a) => setTrackAccess(tx, a, { channelId: track.id, userId: second.id, allow: false }));
    await expect(withActor(second, (tx, a) => chatAccess(tx, a, track.id))).rejects.toMatchObject({ status: 404 });
    const lobby = await withActor(founder, (tx, a) => createChannel(tx, a, { kind: 'global', slug: 'global', name: 'Lobby' }));
    await expect(withActor(scopedJudge, (tx, a) => chatAccess(tx, a, lobby.id))).rejects.toMatchObject({ status: 404 });
    expect((await withActor(first, (tx, a) => chatAccess(tx, a, lobby.id))).channel.id).toBe(lobby.id);

    const ticket = await withActor(first, (tx, a) => myTicket(tx, a, eventB.id, true));
    expect(ticket?.token).toMatch(/^HTD-/);
    await expect(liveEvent(eventB.id)).rejects.toMatchObject({ status: 404 });
    await expect(withActor(founder, (tx, a) => scanTicket(tx, a, eventB.id, ticket!.token))).rejects.toMatchObject({ code: 'event_phase' });
    await phase(eventB.id, 'REGISTRATION_CLOSED');
    await phase(eventB.id, 'EVENT_LIVE');
    expect((await liveEvent(eventB.id)).serverNow).toEqual(expect.any(String));
    const presentation = { kind: 'presentation', title: 'First demo', detail: 'Public', startsAt: null, state: 'live' } as const;
    await expect(withActor(admin, (tx, a) => updateStage(tx, a, eventB.id, presentation))).rejects.toMatchObject({ status: 403 });
    await withActor(founder, (tx, a) => updateStage(tx, a, eventB.id, presentation));
    await withActor(founder, (tx, a) => updateStage(tx, a, eventB.id, { ...presentation, title: 'Second demo' }));
    const live = await readStage(eventB.id);
    expect(live.items.filter(i => i.state === 'live')).toEqual([expect.objectContaining({ title: 'Second demo' })]);
    expect(live.items.find(i => i.title === 'First demo')?.state).toBe('complete');

    const incident = { component: 'chat', title: 'Synthetic delay', state: 'investigating', publish: false, update: 'Internal draft' } as const;
    await expect(withActor(admin, (tx, a) => setIncident(tx, a, incident))).rejects.toMatchObject({ status: 403 });
    const draftIncident = await withActor(founder, (tx, a) => setIncident(tx, a, incident));
    expect((await statusOverview()).incidents.some(i => i.id === draftIncident.id)).toBe(false);
    await withActor(founder, (tx, a) => setIncident(tx, a, { ...incident, id: draftIncident.id, publish: true, update: 'Public update' }));
    expect((await statusOverview()).incidents.find(i => i.id === draftIncident.id)?.updates).toEqual([
      expect.objectContaining({ update: 'Public update' }),
    ]);

    await expect(withActor(scopedJudge, (tx, a) => scanTicket(tx, a, eventB.id, ticket!.token))).rejects.toMatchObject({ status: 403 });
    const scans = await Promise.all([1, 2].map(() => withActor(founder, (tx, a) => scanTicket(tx, a, eventB.id, ticket!.token))));
    expect(scans.filter(scan => scan.changed)).toHaveLength(1);
    await phase(eventB.id, 'EVENT_COMPLETED');
    expect((await readStage(eventB.id)).items.some(i => i.state === 'live')).toBe(false);
    const certificate = await withActor(founder, (tx, a) => issueCertificate(tx, a, eventB.id, first.id, false));
    expect(await verifyCertificate(eventB.id, certificate.code)).toMatchObject({ valid: true, event: 'Test event B' });
    await withActor(founder, (tx, a) => issueCertificate(tx, a, eventB.id, first.id, true));
    await expect(verifyCertificate(eventB.id, certificate.code)).rejects.toMatchObject({ status: 404 });

    expect(await withActor(admin, (tx, a) => changeGrant(tx, a, judgeGrant, 'revoke'), judge.id)).toEqual({ changed: true });
    await expect(withActor(judge, listEvents)).rejects.toMatchObject({ status: 401 });
    judge.sessionId = await session(judge.id, true);
    expect(await withActor(judge, listEvents)).toEqual([]);
    expect(await db.select().from(s.osAudit).where(and(eq(s.osAudit.eventId, eventA.id), eq(s.osAudit.subject, judge.id))))
      .toEqual([expect.objectContaining({ action: 'scoped_role_granted' }), expect.objectContaining({ action: 'scoped_role_revoked' })]);
  } finally {
    if (old === undefined) delete process.env.HTD_OWNER_EMAIL;
    else process.env.HTD_OWNER_EMAIL = old;
    if (gate === undefined) delete process.env.HTD_ENROLLMENT;
    else process.env.HTD_ENROLLMENT = gate;
  }
});
