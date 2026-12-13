import { z } from 'zod';
export const DARKHAN = 'darkhan-os-2027';
export const portal = process.env.NEXT_PUBLIC_HTD_2027 === '1';
export const skills = ['Код', 'Дизайн', 'Электроник', 'Судалгаа', 'Илтгэл', 'AI'] as const;
export const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Шаардлагагүй'] as const;
export const plans = ['Багтай', 'Ганцаараа', 'Баг хайж байна'] as const;
export const display = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[\p{L}\p{M}\d ._–-]+$/u)
  .refine((x) => !/(?:\d[ .-]*){8}|discord|https?|www\./i.test(x));
export const discord = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.]{2,32}$/)
  .optional();
export const learner = z
  .object({
    name: display,
    school: display,
    skill: z.enum(skills),
    intro: z.string().trim().min(10).max(300),
    plan: z.enum(plans),
    size: z.enum(sizes).optional(),
  })
  .strict();
export const stations = { arduino: 'Arduino', printer: '3D хэвлэлт · ажилтны хяналттай' };
const kind = z.enum(['arduino', 'printer']);
const teamId = z.string().uuid();
export const operation = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('coach'),
      adult: z.literal(true),
      acceptedPolicy: z.literal(true),
      revision: z.number().int().positive(),
      printName: display,
      size: z.enum(sizes).optional(),
      discord,
      expertise: z.array(z.enum(skills)).min(1).max(skills.length),
      bio: z.string().trim().min(10).max(500),
    })
    .strict(),
  z.object({
    action: z.literal('badge'),
    discord,
    printName: display,
    size: z.enum(sizes),
    sponsorEmail: z.boolean().optional(),
  }),
  z.object({ action: z.literal('briefing'), body: z.string().trim().min(1).max(1000), approved: z.literal(true) }),
  z.object({ action: z.literal('stock'), kind, total: z.number().int().min(0).max(150) }),
  z.object({ action: z.literal('claim'), kind }),
  z.object({ action: z.literal('request'), teamId }),
  z.object({ action: z.literal('respond'), id: z.string().uuid(), accept: z.boolean() }),
  z.object({ action: z.literal('mentor'), teamId, mentorId: z.string().uuid().nullable() }),
  z.object({ action: z.literal('note'), teamId, note: z.string().trim().max(500) }),
  z.object({ action: z.literal('task'), title: z.string().trim().min(1).max(120) }),
  z.object({ action: z.literal('school'), name: display }),
  z.object({ action: z.literal('unschool'), key: z.string().trim().min(2).max(80) }),
  z.object({ action: z.literal('toggle'), id: z.string().uuid(), done: z.boolean() }),
  z.object({ action: z.literal('notice'), text: z.string().trim().max(500) }),
  z.object({
    action: z.literal('logo'),
    asset: z.string().regex(/^[a-zA-Z0-9_-]+\.(png|webp|jpg)$/),
    alt: display,
    position: z.number().int().min(0).max(99),
    link: z.union([
      z.literal(''),
      z
        .url({ protocol: /^https$/ })
        .max(300)
        .refine((x) => !new URL(x).username && !new URL(x).password),
    ]),
    approved: z.boolean(),
  }),
]);
export type Operation = z.infer<typeof operation>;
export type Logo = Extract<Operation, { action: 'logo' }>;
/** Project categories (immutable ids shared with the legacy tracks). */
export const categoryLabels = { digital: 'Дижитал ба AI', engineering: 'Шинэ бүтээл ба инженерчлэл', open: 'Нээлттэй инноваци' } as const;
export const awardLabels = { grand: 'Тэргүүн шагнал', ...categoryLabels } as const;
