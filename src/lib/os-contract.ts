import { discord,skills } from "./darkhan";
import { projectDetails } from './darkhan-hardware';
import { z } from 'zod';

export const scopedRoles = ['founder', 'super_admin', 'admin', 'organizer', 'judge', 'mentor', 'participant', 'moderator', 'volunteer', 'sponsor'] as const;
export type ScopedRole = typeof scopedRoles[number];
export const itemId = z.string().min(1).max(100);
export const scopeInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('platform') }).strict(),
  z.object({ kind: z.literal('organization'), id: itemId }).strict(),
  z.object({ kind: z.literal('event'), id: itemId }).strict(),
]);
export type Scope = z.infer<typeof scopeInput>;
export const managementInput = z.object({ slug: z.string().min(3).max(70).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: z.string().trim().min(1).max(120) });
export const eventInput = managementInput.extend({ organizationId: itemId, capacity: z.number().int().min(1).max(100_000) }).strict();
export const roleInput = z.object({ scope: scopeInput, userId: itemId, role: z.enum(scopedRoles) }).strict();

const question = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/),
  label: z.string().trim().min(1).max(200),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(20).optional(),
}).strict();
export type EventQuestion = z.infer<typeof question>;
export const formInput = z.object({
  expectedRevision: z.number().int().min(0),
  questions: z.array(question).max(30).refine(q => new Set(q.map(x => x.id)).size === q.length),
  policyVersion: z.string().trim().min(1).max(100),
  policy: z.string().trim().min(1).max(8000),
  open: z.boolean(),
}).strict();
export const applicationInput = z.object({
  discord,revision: z.number().int().min(1), acceptedPolicy: z.literal(true), adult: z.boolean(),
  answers: z.record(z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/), z.string().trim().max(500))
    .refine(a => Object.keys(a).length <= 30),
}).strict();
export const reviewInput = z.object({
  verified: z.literal(true).optional(), userId: itemId, status: z.enum(['accepted', 'waitlist', 'rejected']),
}).strict();

export const teamInput = z.object({ name: z.string().trim().min(2).max(80), recruiting: z.boolean(), skill:z.enum(skills).optional() }).strict();
export const invitationInput = z.object({ teamId: itemId, userId: itemId }).strict();
export const invitationResponse = z.object({ invitationId: itemId, accept: z.boolean() }).strict();
export const projectCategories = ['digital', 'engineering', 'open'] as const;
export type ProjectCategory = (typeof projectCategories)[number];
export const projectInput = z.object({
  title: z.string().trim().min(2).max(100), summary: z.string().trim().min(1).max(4000),
  category: z.enum(projectCategories).optional(),
  details: projectDetails.optional(), // HTD 2027 official submission fields (rules §9)
}).strict();
export type ProjectDraft = z.infer<typeof projectInput>;
export const projectUpdate = projectInput.extend({ expectedRevision: z.number().int().min(0) }).strict();
export const submissionInput = z.object({ expectedRevision: z.number().int().min(0) }).strict();
export const taskInput = z.object({
  title: z.string().trim().min(1).max(120), kind: z.enum(['task', 'milestone']),
  complete: z.boolean(), taskId: itemId.optional(),
}).strict();
export const submissionSettingsInput = z.object({
  enabled: z.boolean(), locked: z.boolean(), deadline: z.iso.datetime({ offset: true }).nullable(),
}).strict();

const criterion = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), label: z.string().trim().min(1).max(120),
  weight: z.number().int().min(1).max(100),
}).strict();
export type Criterion = z.infer<typeof criterion>;
export const roundInput = z.object({
  stage: z.enum(['expo', 'final']).optional(),
  name: z.string().trim().min(1).max(100), minimumJudges: z.number().int().min(1).max(8),
  criteria: z.array(criterion).min(1).max(15).refine(c => c.reduce((n, x) => n + x.weight, 0) === 100
    && new Set(c.map(x => x.key)).size === c.length),
}).strict();
export const assignmentInput = z.object({ roundId: itemId, submissionId: itemId, judgeId: itemId }).strict();
export const evaluationInput = z.object({
  // Upper bound per criterion (rubric points or 0–10) is checked by the server against the round's scale.
  assignmentId: itemId, values: z.record(z.string(), z.number().int().min(0).max(100)),
  note: z.string().trim().max(4000), finalize: z.boolean(),
}).strict();
export const conflictInput = z.object({ assignmentId: itemId, reason: z.string().trim().min(1).max(1000) }).strict();
export const correctionInput = z.object({ assignmentId: itemId, reason: z.string().trim().min(1).max(1000) }).strict();
export const roundStateInput = z.object({ publicationApproved:z.literal(true).optional(), roundId: itemId, state: z.enum(['open', 'published']) }).strict();
export type PublishedRank = { team?: string; category?: ProjectCategory | null; rank: number; projectId: string; title: string; score: number; evaluations: number };
/** One grand prize plus one award per category. A project never receives two cash awards. */
export type Award = { award: 'grand' | ProjectCategory; projectId: string; title: string; team?: string };
/** Approved HTD 2027 rubric: 100 weighted points. */
export const DARKHAN_RUBRIC = [20, 25, 15, 25, 15] as const;

export const mentorProfileInput = z.object({
  bio: z.string().trim().min(1).max(1200),
  expertise: z.array(z.string().trim().min(1).max(80)).min(1).max(12).refine(x => new Set(x).size === x.length),
}).strict();
export const mentorSlotInput = z.object({
  startsAt: z.iso.datetime({ offset: true }), endsAt: z.iso.datetime({ offset: true }),
}).strict();
export const mentorBookingInput = z.object({ slotId: itemId, mentorId: itemId, topic: z.string().trim().min(1).max(500) }).strict();
export const mentorActionInput = z.discriminatedUnion('action', [
  z.object({ slotId: itemId, action: z.enum(['confirm', 'cancel']) }).strict(),
  z.object({ slotId: itemId, action: z.literal('complete'), note: z.string().trim().max(2000) }).strict(),
  z.object({ slotId: itemId, action: z.literal('feedback'), feedback: z.string().trim().min(1).max(1200) }).strict(),
]);

export const eventPhaseInput = z.object({
  phase: z.enum(['CONCEPT', 'INTERNAL_TESTING', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'EVENT_LIVE', 'EVENT_COMPLETED']),
  countdownTo: z.iso.datetime({ offset: true }).nullable(),
}).strict();
export const scanInput = z.object({ token: z.string().regex(/^HTD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/), direction: z.enum(['in', 'out']).optional() }).strict();
export const certificateInput = z.object({ userId: itemId, revoke: z.boolean().default(false) }).strict();

export const stageInput = z.object({
  id: itemId.optional(),
  kind: z.enum(['presentation', 'announcement']),
  title: z.string().trim().min(1).max(120),
  detail: z.string().trim().max(1200),
  startsAt: z.iso.datetime({ offset: true }).nullable(),
  state: z.enum(['draft', 'scheduled', 'live', 'complete', 'hidden']),
}).strict().refine(v => v.kind === 'presentation' || v.state !== 'live');
export const statusInput = z.object({
  id: itemId.optional(), component: z.enum(['workspace', 'enrollment', 'chat', 'notifications']),
  title: z.string().trim().min(1).max(120), update: z.string().trim().min(1).max(1200),
  state: z.enum(['investigating', 'identified', 'monitoring', 'resolved']), publish: z.boolean(),
}).strict();

export interface ResultsPublishedEvent {
  eventId: string;
  roundId: string;
  publishedAt: string;
}
