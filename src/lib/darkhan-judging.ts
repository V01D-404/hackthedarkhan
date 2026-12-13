// Plain shared module for the HTD 2027 judging desk (client + server). No server imports here.
import { z } from 'zod';
import { itemId } from './os-contract';

/** Official §10 conflict categories. */
export const judgeConflictCategories = ['mentored', 'family', 'financial', 'organisation', 'school', 'other'] as const;
export type JudgeConflictCategory = (typeof judgeConflictCategories)[number];
export const conflictLabels: Record<JudgeConflictCategory, string> = {
  mentored: 'Менторлосон баг',
  family: 'Гэр бүл, ураг төрөл',
  financial: 'Санхүүгийн холбоо',
  organisation: 'Байгууллагын холбоо',
  school: 'Нэг сургууль',
  other: 'Бусад шууд холбоо',
};

/** Official rubric order (§10): index 1 = functionality, index 3 = student contribution (tie-break order). */
export const rubricLabels = [
  'Асуудал ба хэрэглэгчийн хэрэгцээ',
  'Ажиллагаа ба туршилт',
  'Шинэлэг байдал',
  'Сурагчийн ойлголт ба бодит оролцоо',
  'Хөгжих боломж ба танилцуулга',
] as const;
export const CONTRIBUTION = 3;
export const FUNCTIONALITY = 1;

export type ScoreScale = 'ten' | 'points';
/** Largest value a judge may enter for a criterion. */
export const criterionMax = (scale: ScoreScale | undefined, weight: number) => (scale === 'points' ? weight : 10);
/** Points (out of the criterion weight) represented by an entered value. */
export const criterionPoints = (scale: ScoreScale | undefined, weight: number, value: number) =>
  scale === 'points' ? value : (value * weight) / 10;
export const clamp = (value: number, max: number) => (Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : 0);

/** Booth number from "12", "booth-12", "#12" or "№12"; otherwise null. */
export function boothQuery(q: string) {
  const m = /^(?:booth[-\s]?|#|№\s?)?0*(\d{1,3})$/i.exec(q.trim());
  return m ? Number(m[1]) : null;
}
/** Judge search: booth ID exactly, or project / team name containing the text. */
export function matchesWork(q: string, row: { booth: number | null; team: string | null; title?: string | null }) {
  const text = q.trim().toLowerCase();
  if (!text) return true;
  const booth = boothQuery(text);
  if (booth !== null && row.booth === booth) return true;
  return [row.team, row.title, row.booth ? 'booth-' + row.booth : ''].some((v) => (v ?? '').toLowerCase().includes(text));
}

const note = z.string().trim().max(500);
export const judgingAction = z.discriminatedUnion('action', [
  // Judge declares a conflict on their own assignment → recusal.
  z.object({ action: z.literal('declare'), assignmentId: itemId, category: z.enum(judgeConflictCategories), note }).strict(),
  // Organizer records a conflict for any judge and team.
  z.object({ action: z.literal('record'), judgeId: itemId, teamId: itemId, category: z.enum(judgeConflictCategories), note }).strict(),
  // Organizer records (or clears) a judge's private school affiliation.
  z.object({ action: z.literal('school'), judgeId: itemId, schoolKey: z.string().trim().min(2).max(80).nullable() }).strict(),
  // Organizer applies the previewed automatic route; the signature must match the current plan.
  z.object({ action: z.literal('route'), roundId: itemId, signature: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
  // Organizer excludes an incomplete (draft) evaluation. It is never counted as zero.
  z.object({ action: z.literal('exclude'), assignmentId: itemId, reason: z.string().trim().min(3).max(500) }).strict(),
  // Organizer or chair records the reasoned order for an exact tie.
  z.object({
    action: z.literal('tie'), roundId: itemId,
    ordered: z.array(itemId).min(2).max(40).refine((x) => new Set(x).size === x.length),
    reason: z.string().trim().min(10).max(1000),
  }).strict(),
]);
export type JudgingAction = z.infer<typeof judgingAction>;
