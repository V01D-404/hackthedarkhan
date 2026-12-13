// Shared (client + server) contract for HTD 2027 hardware reservations, printer slots, material
// declarations, official submission fields (rules §9) and category-change requests (rules §4.1).
// Plain module: safe to import from server components and route handlers.
import { z } from 'zod';

export const RESERVATION_STATES = ['reserved', 'handed_out', 'returned', 'cancelled'] as const;
export type ReservationState = (typeof RESERVATION_STATES)[number];
export const ACTIVE_STATES = ['reserved', 'handed_out'] as const satisfies readonly ReservationState[];
/** Fixed cap: a team holds at most this many upcoming/active 3D printer slots. */
export const PRINTER_TEAM_LIMIT = 2;

export const itemStateLabels: Record<ReservationState, string> = {
  reserved: 'Захиалсан · авахыг хүлээж буй',
  handed_out: 'Олгосон',
  returned: 'Буцааж өгсөн',
  cancelled: 'Цуцалсан',
};
export const slotStateLabels: Record<ReservationState, string> = {
  reserved: 'Захиалсан',
  handed_out: 'Хэвлэж байна',
  returned: 'Дууссан',
  cancelled: 'Цуцалсан',
};

const ref = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/);
const text = (max: number) => z.string().trim().max(max);
const httpsUrl = z
  .url({ protocol: /^https$/ })
  .max(300)
  .refine((x) => !new URL(x).username && !new URL(x).password);
const category = z.enum(['digital', 'engineering', 'open']);

/** Official §9 submission fields. Drafts may be partial; submission requires every text field and one link. */
export const projectDetails = z
  .object({
    problem: text(1500),
    solution: text(1500),
    evidence: text(1500),
    contributions: text(1500),
    mentorHelp: text(800),
    prior: text(1500),
    ai: text(800),
    sources: text(1500),
    future: text(800),
    codeUrl: z.union([z.literal(''), httpsUrl]),
    mediaUrl: z.union([z.literal(''), httpsUrl]),
  })
  .partial()
  .strict();
export type ProjectDetails = z.infer<typeof projectDetails>;

export const detailFields = [
  ['problem', 'Шийдэх асуудал, хэрэглэгч', 'Ямар асуудлыг хэнд зориулж шийдэж байна вэ?'],
  ['solution', 'Шийдэл', 'Таны шийдэл юу хийдэг, хэрхэн ажилладаг вэ?'],
  ['evidence', 'Ажиллах загвар ба туршилтын нотолгоо', 'Юу ажиллаж байгаа, хэрхэн туршсан, ямар үр дүн гарсан. Дуусаагүй бол аль хэсэг нь дутуу вэ?'],
  ['contributions', 'Гишүүн бүрийн оруулсан хувь нэмэр', 'Гишүүн тус бүр юу хийснийг бичнэ үү (нэрийн оронд үүрэг/дугаар ашиглаж болно).'],
  ['mentorHelp', 'Менторын тусламж', 'Ментор юунд тусалсан бэ? Тусламж аваагүй бол “Аваагүй” гэж бичнэ үү.'],
  ['prior', 'Өмнө бэлтгэсэн материал', 'Арга хэмжээнээс өмнө хийсэн санаа, код, эд анги, загвар. Байхгүй бол “Байхгүй”.'],
  ['ai', 'AI хэрэглээ', 'Ямар AI хэрэгсэл, юунд ашигласан, өөрсдөө юу хийсэн бэ? Ашиглаагүй бол “Ашиглаагүй”.'],
  ['sources', 'Эх сурвалж ба лиценз', 'Ашигласан сан, загвар, зураг, бэлэн эд анги, тэдгээрийн лиценз, өөрсдийн өөрчлөлт.'],
  ['future', 'Цаашдын хөгжүүлэлт', 'Дараагийн алхам, сайжруулах санаа.'],
] as const satisfies readonly (readonly [keyof ProjectDetails, string, string])[];

const contact = /[^\s@]+@[^\s@]+\.[^\s@]+|(?:\d[ .-]*){8}/;
/** Children's contact details never belong in a project page. Returns the offending field, if any. */
export function contactInDetails(details: ProjectDetails | null | undefined) {
  if (!details) return null;
  return detailFields.find(([key]) => contact.test(details[key] ?? ''))?.[0] ?? null;
}
/** Fields still missing before the project can be submitted (HTD 2027). */
export function missingDetails(details: ProjectDetails | null | undefined) {
  const missing: string[] = detailFields.filter(([key]) => (details?.[key] ?? '').trim().length < 2).map(([key]) => key);
  if (!details?.codeUrl && !details?.mediaUrl) missing.push('link');
  return missing;
}

const isoTime = z.iso.datetime({ offset: true });
export const hardwareInput = z.discriminatedUnion('action', [
  // Team (accepted participant on a formed team)
  z.object({ action: z.literal('reserve'), itemId: ref }).strict(),
  z.object({ action: z.literal('book'), slotId: ref }).strict(),
  z.object({ action: z.literal('cancel'), kind: z.enum(['item', 'slot']), id: ref }).strict(),
  z
    .object({
      action: z.literal('declare'),
      parts: text(2000).min(2),
      tools: text(1000),
      risky: z.boolean(),
      expectedRevision: z.number().int().min(0),
    })
    .strict(),
  z.object({ action: z.literal('categoryRequest'), to: category, reason: text(500).min(5) }).strict(),
  z.object({ action: z.literal('categoryWithdraw'), id: ref }).strict(),
  // Organizer (event.manage)
  z
    .object({
      action: z.literal('item'),
      id: ref.optional(),
      name: z.string().trim().min(2).max(80),
      note: text(300),
      total: z.number().int().min(0).max(500),
      teamLimit: z.number().int().min(1).max(20),
      supervised: z.boolean(),
    })
    .strict(),
  z.object({ action: z.literal('advance'), kind: z.enum(['item', 'slot']), id: ref, to: z.enum(['handed_out', 'returned', 'cancelled']) }).strict(),
  z
    .object({ action: z.literal('slot'), printer: z.string().trim().min(1).max(60), startsAt: isoTime, endsAt: isoTime, note: text(300) })
    .strict(),
  z.object({ action: z.literal('closeSlot'), id: ref }).strict(),
  z.object({ action: z.literal('review'), teamId: ref, note: text(300) }).strict(),
  z.object({ action: z.literal('categoryDecision'), id: ref, approve: z.boolean() }).strict(),
]);
export type HardwareInput = z.infer<typeof hardwareInput>;
