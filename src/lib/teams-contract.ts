// Request contract for /api/v2/darkhan/teams (team discovery, invitations, suggestions, mentor auto-assign).
import { z } from 'zod';
import { categoryLabels, display, skills } from './darkhan';

const uuid = z.string().uuid();
const category = z.enum(Object.keys(categoryLabels) as [keyof typeof categoryLabels, ...(keyof typeof categoryLabels)[]]);
export const teamsView = z.enum(['builder', 'org', 'plan', 'mentor']);
export const teamsAction = z.discriminatedUnion('action', [
  /** Solo student: show/hide me to captains and organizers. */
  z.object({ action: z.literal('visible'), visible: z.boolean() }).strict(),
  /** Captain: what the team looks for. */
  z
    .object({
      action: z.literal('profile'),
      wanted: z.array(z.enum(skills)).max(skills.length).refine((v) => new Set(v).size === v.length),
      category: category.nullable(),
      recruiting: z.boolean(),
    })
    .strict(),
  /** Captain → opted-in solo student. The student joins only by accepting. */
  z.object({ action: z.literal('invite'), userId: uuid }).strict(),
  z.object({ action: z.literal('uninvite'), invitationId: uuid }).strict(),
  /** Student withdraws a pending join request. */
  z.object({ action: z.literal('unrequest'), teamId: uuid }).strict(),
  /** Organizer proposes a team of 2–4 opted-in solo students; the first member is the proposed captain. */
  z
    .object({
      action: z.literal('suggest'),
      name: display,
      category: category.nullable(),
      members: z.array(uuid).min(2).max(4).refine((v) => new Set(v).size === v.length),
    })
    .strict(),
  z.object({ action: z.literal('answer'), suggestionId: uuid, accept: z.boolean() }).strict(),
  z.object({ action: z.literal('withdraw'), suggestionId: uuid }).strict(),
  /** Organizer applies exactly the previewed mentor plan (fingerprint must match). */
  z.object({ action: z.literal('apply'), fingerprint: z.string().regex(/^[a-f0-9]{32}$/) }).strict(),
  /** Organizer releases a manual assignment or hold so the planner may assign the team again. */
  z.object({ action: z.literal('release'), teamId: uuid }).strict(),
  /** Open (create if missing) the supervised team channel. */
  z.object({ action: z.literal('channel'), teamId: uuid.optional() }).strict(),
  /** Mentor focus categories for the planner. */
  z.object({ action: z.literal('focus'), categories: z.array(category).max(3).refine((v) => new Set(v).size === v.length) }).strict(),
]);
export type TeamsAction = z.infer<typeof teamsAction>;
