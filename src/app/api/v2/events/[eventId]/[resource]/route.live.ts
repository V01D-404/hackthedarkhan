import {after} from 'next/server';
import {rankSkills} from '@/server/darkhan-ranking';
import { DARKHAN,operation } from '@/lib/darkhan';
import { operate } from '@/server/darkhan-operations';
import { l } from '@/lib/i18n/core';
import { applicationInput, formInput, itemId, reviewInput, teamInput, invitationInput, invitationResponse, projectUpdate, submissionInput, submissionSettingsInput, taskInput, assignmentInput, conflictInput, correctionInput, evaluationInput, roundInput, roundStateInput, mentorProfileInput, mentorSlotInput, mentorBookingInput, mentorActionInput, eventPhaseInput, scanInput, certificateInput, stageInput } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { bad, clientIp, handle, json, notFound, readJson } from '@/server/http';
import { applicationForReview, listApplications, ownApplication, publicForm, readForm, reviewApplication, submitApplication, updateForm } from '@/server/os-enrollment';
import { assignJudge, assignments, correct, createRound, judgeWork, publicResults, recuse, rounds, score, transitionRound } from '@/server/os-judging';
import { issueCertificate, liveEvent, liveOperationCounts, myCertificate, myTicket, scanTicket, setEventPhase, verifyCertificate } from '@/server/os-live';
import { managedStage, readStage, updateStage } from '@/server/os-stage';
import { addSlot, availability, mentorProfiles, mentorQueue, requestBooking, saveMentorProfile, updateBooking } from '@/server/os-mentors';
import { answerInvite, createTeam, incomingInvites, invite, readProject, saveProject, saveTask, submissionSettings, submissions, submitProject, tasks, teams } from '@/server/os-projects';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { requireResourceSpace } from '@/server/darkhan-host-guard';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ eventId: string; resource: string }> };
const invalid = () => bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');

async function route(params: Context['params']) {
  const { eventId, resource } = await params;
  if (!itemId.safeParse(eventId).success) throw invalid();
  return { eventId, resource };
}

export const GET = handle(async (req: Request, { params }: Context) => {
  const { eventId, resource } = await route(params);
  if (resource === 'enrollment') {
    await rateLimit('public-form:' + clientIp(req), 120, 60);
    return json({ ok: true, item: await publicForm(eventId) });
  }
  if (resource === 'results') {
    await rateLimit('public-results:' + clientIp(req), 120, 60);
    const round = itemId.safeParse(new URL(req.url).searchParams.get('roundId'));
    if (!round.success) throw invalid();
    return json({ ok: true, ...await publicResults(eventId, round.data) });
  }
  if (resource === 'live') {
    await rateLimit('public-live:' + clientIp(req), 120, 60);
    return json({ ok: true, item: await liveEvent(eventId) });
  }
  if (resource === 'stage') {
    await rateLimit('public-stage:' + clientIp(req), 120, 60);
    return json({ ok: true, item: await readStage(eventId) });
  }
  if (resource === 'certificate-validation') {
    await rateLimit('certificate-validation:' + clientIp(req), 60, 60);
    const code = new URL(req.url).searchParams.get('code');
    if (!code || !/^[A-Za-z0-9_-]{24}$/.test(code)) throw invalid();
    return json({ ok: true, ...await verifyCertificate(eventId, code) });
  }
  const user = await requireUser();
  requireResourceSpace(user, req.method, resource);
  await rateLimit('os-event-read:' + user.id, 120, 60);
  if (resource === 'form') return json({ ok: true, item: await withActor(user, (tx, actor) => readForm(tx, actor, eventId)) });
  if (resource === 'application') return json({ ok: true, item: await withActor(user, (tx, actor) => ownApplication(tx, actor, eventId)) });
  if (resource === 'applications') {
    const query = new URL(req.url).searchParams;
    const cursor = itemId.optional().safeParse(query.get('cursor') ?? undefined);
    const subject = itemId.optional().safeParse(query.get('userId') ?? undefined);
    if (!cursor.success || !subject.success) throw invalid();
    const userId = subject.data;
    if (userId) return json({ ok: true, item: await withActor(user, (tx, actor) => applicationForReview(tx, actor, eventId, userId)) });
    const rows = await withActor(user, (tx, actor) => listApplications(tx, actor, eventId, cursor.data));
    return json({ ok: true, items: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].id : null });
  }
  if (resource === 'teams') {
    const cursor = itemId.optional().safeParse(new URL(req.url).searchParams.get('cursor') ?? undefined);
    if (!cursor.success) throw invalid();
    return json({ ok: true, ...await withActor(user, (tx, actor) => teams(tx, actor, eventId, cursor.data)) });
  }
  if (resource === 'team-invitations') return json({ ok: true, items: await withActor(user, (tx, actor) => incomingInvites(tx, actor, eventId)) });
  if (resource === 'project') return json({ ok: true, item: await withActor(user, (tx, actor) => readProject(tx, actor, eventId)) });
  if (resource === 'submissions') return json({ ok: true, items: await withActor(user, (tx, actor) => submissions(tx, actor, eventId)) });
  if (resource === 'tasks') return json({ ok: true, items: await withActor(user, (tx, actor) => tasks(tx, actor, eventId)) });
  if (resource === 'rounds') return json({ ok: true, items: await withActor(user, (tx, actor) => rounds(tx, actor, eventId)) });
  if (resource === 'judge-work' || resource === 'assignments') {
    const round = itemId.safeParse(new URL(req.url).searchParams.get('roundId'));
    if (!round.success) throw invalid();
    const items = resource === 'judge-work'
      ? await withActor(user, (tx, actor) => judgeWork(tx, actor, eventId, round.data))
      : await withActor(user, (tx, actor) => assignments(tx, actor, eventId, round.data));
    return json({ ok: true, items });
  }
  if (resource === 'mentors') return json({ ok: true, items: await withActor(user, (tx, actor) => mentorProfiles(tx, actor, eventId)) });
  if (resource === 'mentor-slots') return json({ ok: true, items: await withActor(user, (tx, actor) => availability(tx, actor, eventId)) });
  if (resource === 'mentor-bookings') return json({ ok: true, items: await withActor(user, (tx, actor) => mentorQueue(tx, actor, eventId)) });
  if (resource === 'stage-items') return json({ ok: true, items: await withActor(user, (tx, actor) => managedStage(tx, actor, eventId)) });
  if (resource === 'live-operations') return json({ ok: true, item: await withActor(user, (tx, actor) => liveOperationCounts(tx, actor, eventId)) });
  if (resource === 'ticket') return json({ ok: true, item: await withActor(user, (tx, actor) => myTicket(tx, actor, eventId, false)) });
  if (resource === 'certificate') return json({ ok: true, item: await withActor(user, (tx, actor) => myCertificate(tx, actor, eventId)) });
  throw notFound();
});

export const PUT = handle(async (req: Request, { params }: Context) => {
  const { eventId, resource } = await route(params);
  const user = await requireUser();
  requireResourceSpace(user, req.method, resource);
  await rateLimit('os-event-write:' + user.id, 60, 60);
  if(resource==='operations' && eventId===DARKHAN){
    const data=await readJson(req,operation);
    await withActor(user,(tx,a)=>operate(tx,a,data));
    return json({ok:true});
  }
  if (resource === 'form') {
    const data = await readJson(req, formInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => updateForm(tx, actor, eventId, data)) });
  }
  if (resource === 'application') {
    const data = await readJson(req, applicationInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => submitApplication(tx, actor, eventId, data)) });
  }
  if (resource === 'applications') {
    const data = await readJson(req, reviewInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => reviewApplication(tx, actor, eventId, data)) });
  }
  if (resource === 'team-invitations') {
    const data = await readJson(req, invitationResponse);
    return json({ ok: true, ...await withActor(user, (tx, actor) => answerInvite(tx, actor, eventId, data)) });
  }
  if (resource === 'project') {
    const data = await readJson(req, projectUpdate);
    return json({ ok: true, item: await withActor(user, (tx, actor) => saveProject(tx, actor, eventId, data)) });
  }
  if (resource === 'submission-controls') {
    const data = await readJson(req, submissionSettingsInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => submissionSettings(tx, actor, eventId, data)) });
  }
  if (resource === 'tasks') {
    const data = await readJson(req, taskInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => saveTask(tx, actor, eventId, data)) });
  }
  if (resource === 'rounds') {
    const data = await readJson(req, roundStateInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => transitionRound(tx, actor, eventId, data)) });
  }
  if (resource === 'judge-work') {
    const data = await readJson(req, evaluationInput);
    return json({ ok: true, ...await withActor(user, (tx, actor) => score(tx, actor, eventId, data)) });
  }
  if (resource === 'mentors') {
    const data = await readJson(req, mentorProfileInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => saveMentorProfile(tx, actor, eventId, data), user.id) });
  }
  if (resource === 'mentor-bookings') {
    const data = await readJson(req, mentorActionInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => updateBooking(tx, actor, eventId, data)) });
  }
  if (resource === 'live') {
    const data = await readJson(req, eventPhaseInput);
    const item=await withActor(user,(tx,actor)=>setEventPhase(tx,actor,eventId,data));
    if(eventId===DARKHAN&&data.phase==='EVENT_LIVE'&&process.env.HTD_MENTOR_RANKING==='approved')after(async()=>{await rankSkills().catch(()=>undefined)});
    return json({ok:true,item});
  }
  if (resource === 'stage-items') {
    const data = await readJson(req, stageInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => updateStage(tx, actor, eventId, data)) });
  }
  if (resource === 'certificate') {
    const data = await readJson(req, certificateInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => issueCertificate(tx, actor, eventId, data.userId, data.revoke)) });
  }
  throw notFound();
});

export const POST = handle(async (req: Request, { params }: Context) => {
  const { eventId, resource } = await route(params);
  const user = await requireUser();
  requireResourceSpace(user, req.method, resource);
  await rateLimit('os-event-write:' + user.id, 60, 60);
  if (resource === 'teams') {
    const data = await readJson(req, teamInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => createTeam(tx, actor, eventId, data)) }, 201);
  }
  if (resource === 'team-invitations') {
    const data = await readJson(req, invitationInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => invite(tx, actor, eventId, data)) }, 201);
  }
  if (resource === 'submissions') {
    const data = await readJson(req, submissionInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => submitProject(tx, actor, eventId, data.expectedRevision)) });
  }
  if (resource === 'rounds') {
    const data = await readJson(req, roundInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => createRound(tx, actor, eventId, data)) }, 201);
  }
  if (resource === 'assignments') {
    const data = await readJson(req, assignmentInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => assignJudge(tx, actor, eventId, data), data.judgeId) }, 201);
  }
  if (resource === 'conflicts') {
    const data = await readJson(req, conflictInput);
    await withActor(user, (tx, actor) => recuse(tx, actor, eventId, data));
    return json({ ok: true });
  }
  if (resource === 'corrections') {
    const data = await readJson(req, correctionInput);
    await withActor(user, (tx, actor) => correct(tx, actor, eventId, data));
    return json({ ok: true });
  }
  if (resource === 'mentor-slots') {
    const data = await readJson(req, mentorSlotInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => addSlot(tx, actor, eventId, data), user.id) }, 201);
  }
  if (resource === 'mentor-bookings') {
    const data = await readJson(req, mentorBookingInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => requestBooking(tx, actor, eventId, data), data.mentorId) }, 201);
  }
  if (resource === 'ticket') return json({ ok: true, item: await withActor(user, (tx, actor) => myTicket(tx, actor, eventId, true)) });
  if (resource === 'check-in') {
    const data = await readJson(req, scanInput);
    return json({ ok: true, ...await withActor(user, (tx, actor) => scanTicket(tx, actor, eventId, data.token, data.direction)) });
  }
  throw notFound();
});
