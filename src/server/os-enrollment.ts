import {eventNotice} from './os-notifications';
import { DARKHAN, learner } from '@/lib/darkhan';
import { approvedEnrollmentPolicies, policyVersion } from './enrollment';
import { hosted } from './access-policy';
import { and, asc, count, eq, gt, inArray, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { l } from '@/lib/i18n/core';
import type { applicationInput, formInput, reviewInput } from '@/lib/os-contract';
import { enrollmentEnabled } from './access-policy';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { can, requirePermission, resolveScope, type Actor } from './os-access';

const conflict = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const closed = () => conflict('enrollment_closed', 'Элсэлт хаалттай байна.', 'Enrollment is closed.');
/** Fixed HTD 2027 rule: at most 8 confirmed students per school, whatever a stored setting says. */
export const SCHOOL_LIMIT = 8;
export const schoolKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const schoolCap = (limit: number | null) => Math.min(limit ?? SCHOOL_LIMIT, SCHOOL_LIMIT);

/** Approved eligible general-education schools. An empty list means no school can be verified. */
export async function approvedSchools(tx: Tx, id: string) {
  return tx.select({ key: s.osSchools.key, name: s.osSchools.name }).from(s.osSchools)
    .where(eq(s.osSchools.eventId, id)).orderBy(asc(s.osSchools.name));
}

async function eventForEnrollment(tx: Tx, id: string) {
  // The legacy event already has a guardian-consent workflow and a single capacity ledger.
  if (id === EVENT_ID) throw notFound();
  return resolveScope(tx, { kind: 'event', id });
}

async function lockedSettings(tx: Tx, id: string) {
  const [settings] = await tx.select({ limit:s.eventSettings.schoolLimit, last:s.eventSettings.lastApplication, capacity: s.eventSettings.capacity, phase: s.eventSettings.lifecycle })
    .from(s.eventSettings).where(eq(s.eventSettings.eventId, id)).for('update');
  if (!settings) throw notFound();
  return settings;
}

async function form(tx: Tx, id: string) {
  const [row] = await tx.select().from(s.osForms).where(eq(s.osForms.eventId, id));
  return row;
}

export async function approvedEvent(tx:Tx,version:string) {
  if (!enrollmentEnabled()) return false;
  if (!hosted()) return process.env.HTD_ENROLLMENT==='local-test';
  // Independent, server-only release interlock. UI visibility never authorizes enrollment.
  if(process.env.HTD_DARKHAN_HANDOVER!=='approved' || process.env.HTD_ENROLLMENT!=='open')return false;
  const [legacy]=await tx.select({id:s.applications.id}).from(s.applications).where(eq(s.applications.eventId,EVENT_ID)).limit(1);
  if(legacy)return false;
  const [base]=await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId,EVENT_ID));
  // Builder eligibility cannot be checked without an approved school list.
  if(!(await approvedSchools(tx,DARKHAN)).length)return false;
  return base?.lifecycle==='REGISTRATION_CLOSED' && !!base.eventApplicationsApproved && base.venueConfirmed && base.dateConfirmed &&
    version===policyVersion() && (await approvedEnrollmentPolicies(tx)).length===3;
}

// The queue records interest only. No admission or ticket until independent review.
async function withinQueue(tx:Tx, settings:Awaited<ReturnType<typeof lockedSettings>>, school:string, position:number) {
  const previous = await tx.select({school:sql<string>`answers->>'school'`}).from(s.osApplications)
    .where(and(eq(s.osApplications.eventId,DARKHAN),inArray(s.osApplications.status,['submitted','accepted','waitlist']),
      sql`${s.osApplications.queueNo} < ${position}`)).orderBy(s.osApplications.queueNo);
  const bySchool=new Map<string,number>();
  const cap=schoolCap(settings.limit);
  let eligible=0;
  for(const row of previous){
    const k=schoolKey(row.school), n=bySchool.get(k)??0;
    if(n<cap){bySchool.set(k,n+1);eligible++}
    if(eligible>=settings.capacity)return false;
  }
  return (bySchool.get(schoolKey(school))??0)<cap;
}

export async function publicForm(id: string) {
  if (!enrollmentEnabled()) throw notFound();
  const db = await getDb();
  return db.transaction(async tx => {
    await eventForEnrollment(tx, id);
    const [settings] = await tx.select({ phase: s.eventSettings.lifecycle }).from(s.eventSettings).where(eq(s.eventSettings.eventId, id));
    const row = await form(tx, id);
    if (!row?.open || settings?.phase !== 'REGISTRATION_OPEN') throw notFound();
    if(id===DARKHAN && !await approvedEvent(tx,row.policyVersion)) throw notFound();
    return row;
  });
}

/** Public pages and the API must agree, including the approval and school gates. */
export async function publicIntakeOpen(id: string) {
  try {
    await publicForm(id);
    return true;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return false;
    throw error;
  }
}

export async function updateForm(tx: Tx, actor: Actor, id: string, input: z.infer<typeof formInput>) {
  const scope = await eventForEnrollment(tx, id);
  requirePermission(actor, 'enrollment.manage', scope);
  if (input.open && !actor.founder) throw forbidden();
  await lockedSettings(tx, id);
  const previous = await form(tx, id);
  if ((previous?.revision ?? 0) !== input.expectedRevision) {
    throw conflict('stale_revision', 'Маягтын хувилбар өөрчлөгдсөн.', 'The form revision changed.');
  }
  const { expectedRevision, ...data } = input;
  const record = { ...data, ...(id===DARKHAN ? {questions:[]} : {}), revision: expectedRevision + 1, eventId: id };
  const [next] = await tx.insert(s.osForms).values(record).onConflictDoUpdate({ target: s.osForms.eventId, set: record }).returning();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: next.open ? 'form_opened' : 'form_saved', subject: String(next.revision) });
  return next;
}

export async function readForm(tx: Tx, actor: Actor, id: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  return (await form(tx, id)) ?? null;
}

export async function ownApplication(tx: Tx, actor: Actor, id: string) {
  const scope = await eventForEnrollment(tx, id);
  const [application] = await tx.select().from(s.osApplications)
    .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, actor.id)));
  if (application) return application;
  if (!can(actor, 'event.read', scope) && !(await form(tx, id))?.open) throw notFound();
  return null;
}

export async function submitApplication(tx: Tx, actor: Actor, id: string, input: z.infer<typeof applicationInput>) {
  const scope = await eventForEnrollment(tx, id);
  if (!enrollmentEnabled()) throw closed();
  const settings = await lockedSettings(tx, id);
  const current = await form(tx, id);
  if (!current?.open || settings.phase !== 'REGISTRATION_OPEN') throw closed();
  if (current.revision !== input.revision) throw conflict('stale_revision', 'Маягтыг дахин ачаална уу.', 'Reload the enrollment form.');
  const special=id===DARKHAN;
  if (special) {
    if(!await approvedEvent(tx,current.policyVersion))throw closed();
    const prior=await ownApplication(tx,actor,id);
    if(prior)return prior;
    if(actor.founder||actor.grants.some(g=>g.role==='super_admin')||actor.grants.some(g=>(g.eventId===id||g.organizationId===scope.organizationId)&&g.role!=='participant'))throw forbidden();
    const [mentor]=await tx.select({user:s.osMentorIntake.userId}).from(s.osMentorIntake).where(and(eq(s.osMentorIntake.eventId,id),eq(s.osMentorIntake.userId,actor.id)));
    if(mentor)throw forbidden();
    // Builders are under-18 general-education students only. Adults may apply as mentors instead.
    if(input.adult)throw bad(l('Builder-ээр зөвхөн 18 нас хүрээгүй ЕБС-ийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.',
      'Only students under 18 may apply as Builders. Adults can apply as mentors.'),'builder_age');
    const parsed=learner.safeParse(input.answers);
    if(!parsed.success)throw bad(l('Мэдээллээ шалгана уу.', 'Check the application.'));
    input.answers=parsed.data;
    const schools=await approvedSchools(tx,id);
    if(schools.length){
      const match=schools.find(x=>x.key===schoolKey(parsed.data.school));
      if(!match)throw bad(l('Сургуулиа батлагдсан жагсаалтаас сонгоно уу.','Choose an approved school.'),'school_not_eligible');
      input.answers={...parsed.data,school:match.name};
    } else if(hosted()) throw closed();
  } else if (!input.adult) throw forbidden();
  const questions = new Map(current.questions.map(q => [q.id, q]));
  for (const [key, answer] of Object.entries(input.answers)) {
    const q = questions.get(key);
    if (!special && (!q || (q.options && answer && !q.options.includes(answer)))) {
      throw bad(l('Асуултын хариултаа шалгана уу.', 'Check the question responses.'), 'invalid_answers');
    }
  }
  if (current.questions.some(q => q.required && !input.answers[q.id])) {
    throw bad(l('Заавал хариулах асуулт үлдсэн байна.', 'Required responses are missing.'), 'invalid_answers');
  }
  const existing = await ownApplication(tx, actor, id);
  if (existing) {
    if (existing.revision === input.revision && Object.keys(existing.answers).length === Object.keys(input.answers).length
      && Object.entries(input.answers).every(([key, value]) => existing.answers[key] === value)) return existing;
    throw conflict('already_applied', 'Хүсэлт өмнө нь бүртгэгдсэн.', 'An application already exists.');
  }
  const queueNo=settings.last+1;
  if(special)await tx.update(s.eventSettings).set({lastApplication:queueNo}).where(eq(s.eventSettings.eventId,id));
  const [row] = await tx.insert(s.osApplications).values({
    adult:input.adult,
    ...(special?{queueNo,status:await withinQueue(tx,settings,input.answers.school,queueNo)?'submitted' as const:'waitlist' as const}:{}),
    eventId: id, userId: actor.id, revision: current.revision, answers: input.answers,
    questions: current.questions, policyVersion: current.policyVersion, acceptedPolicy: current.policy,
  }).returning();
  if(special){
    await tx.insert(s.osBadges).values({eventId:id,userId:actor.id,printName:input.answers.name,discord:input.discord||null,size:input.answers.size??null}).onConflictDoNothing();
    await eventNotice(tx,actor.id,row.status==='waitlist'?'waitlist':'submitted',String(queueNo));
  }
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'application_submitted', subject: actor.id });
  return row;
}

export async function listApplications(tx: Tx, actor: Actor, id: string, cursor?: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  return tx.select({
    id: s.osApplications.userId, status: s.osApplications.status, revision: s.osApplications.revision,
    createdAt: s.osApplications.createdAt, updatedAt: s.osApplications.updatedAt,
  }).from(s.osApplications).where(and(eq(s.osApplications.eventId, id), cursor ? gt(s.osApplications.userId, cursor) : undefined))
    .orderBy(asc(s.osApplications.userId)).limit(51);
}

export async function reviewApplication(tx: Tx, actor: Actor, id: string, input: z.infer<typeof reviewInput>) {
  const scope = await eventForEnrollment(tx, id);
  requirePermission(actor, 'enrollment.manage', scope);
  if (input.userId === actor.id) throw forbidden();
  const settings = await lockedSettings(tx, id);
  const key = and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, input.userId));
  const [before] = await tx.select().from(s.osApplications).where(key);
  if (!before) throw notFound();
  if (before.status === input.status) return before;
  if(id===DARKHAN && before.status==='rejected')throw forbidden();
  if (before.status === 'withdrawn') throw conflict('withdrawn', 'Хүсэлт цуцлагдсан.', 'The application was withdrawn.');
  if (input.status === 'accepted') {
    if (!enrollmentEnabled() || !['REGISTRATION_OPEN', 'REGISTRATION_CLOSED'].includes(settings.phase)) throw closed();
    if(id===DARKHAN){
      if(!input.verified || !await approvedEvent(tx,before.policyVersion))throw forbidden();
      if(before.adult!==false)throw bad(l('Насанд хүрсэн хүнийг Builder-ээр батлах боломжгүй.','Adults cannot be admitted as Builders.'),'builder_age');
      const [same]=await tx.select({n:count()}).from(s.osApplications).where(and(eq(s.osApplications.eventId,id),
        eq(s.osApplications.status,'accepted'),eq(s.osApplications.schoolKey,schoolKey(before.answers.school))));
      if(same.n>=schoolCap(settings.limit))throw conflict('school_limit','Энэ сургуулийн 8 суудал дүүрсэн.','This school already has 8 admitted students.');
      if(!await withinQueue(tx,settings,before.answers.school,before.queueNo!))throw conflict('capacity_full','Хүлээлгийн дараалалтай байна.', 'Waitlisted.');
    }
    const [used] = await tx.select({ n: count() }).from(s.osApplications)
      .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.status, 'accepted')));
    if (used.n >= settings.capacity) throw conflict('capacity_full', 'Эвентийн суудал дүүрсэн.', 'Event capacity is full.');
  }
  const [row] = await tx.update(s.osApplications).set({ verifiedAt:input.status==="accepted" && input.verified ? new Date() : null, status: input.status, updatedAt: new Date() }).where(key).returning();
  if(id===DARKHAN&&input.status!=='rejected')await eventNotice(tx,input.userId,input.status,String(before.queueNo));
  if (before.status === 'accepted' && input.status !== 'accepted') {
    // Membership must not outlive enrollment, including a captain's recruiting permissions.
    const [membership] = await tx.delete(s.osTeamMembers).where(and(
      eq(s.osTeamMembers.eventId, id), eq(s.osTeamMembers.userId, input.userId),
    )).returning({ teamId: s.osTeamMembers.teamId });
    if (membership) {
      const [replacement] = await tx.select({ id: s.osTeamMembers.userId }).from(s.osTeamMembers)
        .where(and(eq(s.osTeamMembers.eventId, id), eq(s.osTeamMembers.teamId, membership.teamId)))
        .orderBy(asc(s.osTeamMembers.createdAt), asc(s.osTeamMembers.userId)).limit(1);
      await tx.update(s.osTeams).set(replacement ? { captainId: replacement.id } : { captainId: null, recruiting: false })
        .where(and(eq(s.osTeams.eventId, id), eq(s.osTeams.id, membership.teamId), eq(s.osTeams.captainId, input.userId)));
    }
  }
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, detail:id===DARKHAN && input.status==='accepted'?'guardian_verified_offline':null, action: 'application_' + input.status, subject: input.userId });
  return row;
}

export async function applicationForReview(tx: Tx, actor: Actor, id: string, userId: string) {
  requirePermission(actor, 'enrollment.manage', await eventForEnrollment(tx, id));
  const [row] = await tx.select().from(s.osApplications)
    .where(and(eq(s.osApplications.eventId, id), eq(s.osApplications.userId, userId)));
  if (!row) throw notFound();
  return row;
}
