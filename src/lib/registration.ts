// Detailed event registration: option lists and validation shared by the form (client) and the server.
// Minimum necessary data. Restricted fields (health, dietary, accessibility, emergency, minor arrangements)
// are stored separately on the server, never in localStorage drafts, public profiles, logs or AI prompts.
import { z } from 'zod';
import { l, type L } from '@/lib/i18n/core';

export const EDUCATION = [
  { id: 'school', label: l('Сургуулийн сурагч', 'School student') },
  { id: 'university', label: l('Их, дээд сургууль / коллежийн оюутан', 'University or college student') },
  { id: 'employed', label: l('Ажилладаг', 'Employed') },
  { id: 'independent', label: l('Бие даасан / бусад', 'Independent or other') },
] as const;

export const FOOD = [
  { id: 'standard', label: l('Ердийн', 'Standard') },
  { id: 'vegetarian', label: l('Цагаан хоолтон', 'Vegetarian') },
  { id: 'vegan', label: l('Веган', 'Vegan') },
  { id: 'halal', label: l('Халал', 'Halal') },
  { id: 'other', label: l('Бусад (доор бичнэ)', 'Other (describe below)') },
] as const;

export const SHIRT = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

export const INTERESTS = [
  { id: 'education', label: l('Боловсрол', 'Education') },
  { id: 'health', label: l('Эрүүл мэнд', 'Health') },
  { id: 'environment', label: l('Байгаль орчин', 'Environment') },
  { id: 'agriculture', label: l('Хөдөө аж ахуй', 'Agriculture') },
  { id: 'city', label: l('Ухаалаг хот', 'Smart city') },
  { id: 'games', label: l('Тоглоом', 'Games') },
  { id: 'robotics', label: l('Робот', 'Robotics') },
  { id: 'finance', label: l('Санхүү', 'Finance') },
  { id: 'culture', label: l('Соёл, урлаг', 'Culture & arts') },
  { id: 'food', label: l('Хүнс', 'Food') },
] as const;

export const TRANSPORT = [
  { id: 'local', label: l('Дарханд амьдардаг', 'I live in Darkhan') },
  { id: 'bus', label: l('Автобус', 'Bus') },
  { id: 'train', label: l('Галт тэрэг', 'Train') },
  { id: 'car', label: l('Хувийн машин / гэр бүл', 'Car / family') },
  { id: 'other', label: l('Бусад', 'Other') },
] as const;

const txt = (max: number) => z.string().trim().max(max);
const phone = z.string().trim().regex(/^[+0-9 ()-]{6,24}$/);

/** Everything beyond the base application (age band, skills, category…) validated by transitions.ts. */
export const detailSchema = z
  .object({
    legalName: txt(80).min(2),
    phone,
    education: z.enum(['school', 'university', 'employed', 'independent']),
    organization: txt(120).min(2),
    grade: txt(40).default(''),
    province: txt(60).min(2),
    city: txt(60).default(''),
    travel: z.enum(['local', 'travelling']),
    transport: txt(40).default(''),
    arrival: txt(40).default(''),
    departure: txt(40).default(''),
    travelHelp: z.boolean().default(false),
    interests: z.array(z.enum(INTERESTS.map((i) => i.id) as [string, ...string[]])).max(5).default([]),
    teamCode: txt(12).default(''),
    eventDayMatching: z.boolean().default(false),
    foodPreference: z.enum(['standard', 'vegetarian', 'vegan', 'halal', 'other']),
    tshirtSize: z.enum(SHIRT),
    mediaConsent: z.boolean().default(false),
    expoPermission: z.boolean().default(false),
    crossBorderConsent: z.literal(true),
    privacyConsent: z.literal(true),
    // restricted
    allergies: txt(200).default(''),
    dietary: txt(200).default(''),
    accessibility: txt(300).default(''),
    comfort: txt(300).default(''),
    emergencyName: txt(80).min(2),
    emergencyPhone: phone,
    emergencyRelation: txt(40).min(2),
    minorArrangement: txt(300).default(''),
    guardianRelation: txt(40).default(''),
    guardianEmail: z.union([z.string().trim().toLowerCase().email().max(254), z.literal('')]).default(''),
  })
  .superRefine((d, ctx) => {
    if (d.travel === 'travelling' && !d.transport) ctx.addIssue({ code: 'custom', path: ['transport'], message: 'transport' });
    if (d.education === 'school' && !d.grade) ctx.addIssue({ code: 'custom', path: ['grade'], message: 'grade' });
  });
export type RegistrationDetail = z.infer<typeof detailSchema>;

/** Fields that never go into the browser's local draft. */
export const RESTRICTED_FIELDS = ['allergies', 'dietary', 'accessibility', 'comfort', 'emergencyName', 'emergencyPhone', 'emergencyRelation', 'minorArrangement', 'guardianName', 'guardianContact', 'guardianEmail', 'guardianRelation', 'phone', 'legalName'] as const;

export const FIELD_ERRORS: Record<string, L> = {
  legalName: l('Овог нэрээ бүтнээр бичнэ үү.', 'Enter your full name.'),
  phone: l('Утасны дугаараа зөв оруулна уу.', 'Enter a valid phone number.'),
  education: l('Одоогийн байдлаа сонгоно уу.', 'Choose what you currently do.'),
  organization: l('Сургууль / байгууллагын нэрээ бичнэ үү.', 'Enter your school or organization.'),
  tshirtSize: l('Футболкийн хэмжээгээ сонгоно уу.', 'Choose a T-shirt size.'),
  foodPreference: l('Хоолны сонголтоо сонгоно уу.', 'Choose a food preference.'),
  grade: l('Анги / курсээ бичнэ үү.', 'Enter your grade or year.'),
  province: l('Аймаг / хотоо бичнэ үү.', 'Enter your province or city.'),
  transport: l('Ирэх тээврийн хэрэгслээ сонгоно уу.', 'Choose how you will travel.'),
  emergencyName: l('Яаралтай үед холбогдох хүний нэр.', 'Emergency contact name.'),
  emergencyPhone: l('Яаралтай үед холбогдох утас.', 'Emergency contact phone.'),
  emergencyRelation: l('Тэр хүн таны хэн болох.', 'Their relationship to you.'),
  crossBorderConsent: l('Гадаад дэд бүтцэд мэдээлэл боловсруулах мэдэгдлийг зөвшөөрөх шаардлагатай.', 'Accept the cross-border processing notice.'),
  privacyConsent: l('Нууцлалын мэдэгдлийг зөвшөөрөх шаардлагатай.', 'Accept the privacy notice.'),
  guardianEmail: l('Асран хамгаалагчийн имэйл шаардлагатай.', 'A guardian email is required.'),
  guardianRelation: l('Асран хамгаалагч таны хэн болохыг бичнэ үү.', 'Enter the guardian’s relationship to you.'),
};
