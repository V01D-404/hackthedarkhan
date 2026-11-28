// Canonical event facts + proposed values, mirrored from HTD_HANDOFF/03_PLATFORM/demo-config.json
// and 01_CONTEXT/MASTER_CONTEXT.md. "Proposed" values must always be labelled as such in the UI.
// Every visible label is bilingual (Mongolian first, English second).
import { l, type L, type Text } from '@/lib/i18n/core';
import type { AgeBand, Affiliation, CategoryId, Condition, CriterionId, Experience, Skill } from './types';

export const EVENT = {
  name: 'HACK THE DARKHAN',
  organizer: 'ZEVQORA',
  organizerNote: l(
    'Оюутан, сурагчдын технологийн баг — бүртгэлтэй компани гэж баталгаажаагүй',
    'a student-led technology team — not verified as a registered company',
  ),
  city: l('Дархан, Монгол', 'Darkhan, Mongolia'),
  monthLabel: l('2027 оны 1-р сар', 'January 2027'),
  dateStatus: l('Огноо, байршил баталгаажаагүй', 'Date and venue not confirmed'),
  format: l('100% танхимаар', '100% onsite'),
  durationProposed: l('12–15 цаг (санал)', '12–15 hours (proposed)'),
  defaultDay: l('08:00–20:00 (санал)', '08:00–20:00 (proposed)'),
  maxTeamSize: 4,
  targetMin: 50,
  targetBase: 80,
  targetStretch: 120,
  liveRegistrations: 0,
  prizeTargetMnt: 2_000_000,
} as const;

export interface CategoryMeta {
  id: CategoryId;
  name: string; // official English track name
  mn: string;
  short: string;
  proposedSeats: number;
  index: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'digital', name: 'Digital & AI', mn: 'Дижитал ба AI', short: 'Digital', proposedSeats: 36, index: '01' },
  { id: 'engineering', name: 'Invention & Engineering', mn: 'Шинэ бүтээл ба инженерчлэл', short: 'Engineering', proposedSeats: 24, index: '02' },
  { id: 'open', name: 'Open Innovation', mn: 'Нээлттэй инноваци', short: 'Open', proposedSeats: 20, index: '03' },
];

export const categoryById = (id: CategoryId): CategoryMeta => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];

/** Subtitle under the official English track name: Mongolian name, or a short English descriptor. */
export const categorySub = (c: CategoryMeta): L =>
  l(c.mn, { digital: 'Software, web, apps, AI', engineering: 'Hardware, prototypes, inventions', open: 'Startups, social and creative ideas' }[c.id]);

export const AGE_BANDS: { id: AgeBand; label: string; range: L }[] = [
  { id: 'Junior', label: 'Junior', range: l('13-аас доош', 'Under 13') },
  { id: 'Youth', label: 'Youth', range: l('13–17', '13–17') },
  { id: 'Open', label: 'Open', range: l('18+', '18+') },
];

export const EXPERIENCE: { id: Experience; label: L; hint: L }[] = [
  { id: 'first', label: l('Анх удаа', 'First time'), hint: l('Hackathon-д анх оролцоно', 'First hackathon') },
  { id: 'some', label: l('Бага зэрэг', 'Some'), hint: l('Төсөл, дугуйлан, хичээлээр хийж үзсэн', 'Built things in a club, class or project') },
  { id: 'experienced', label: l('Туршлагатай', 'Experienced'), hint: l('Олон удаа бүтээл гаргаж байсан', 'Shipped projects many times') },
];

export const AFFILIATIONS: { id: Affiliation; label: L }[] = [
  { id: 'school', label: l('Дарханы ЕБС', 'Darkhan secondary school') },
  { id: 'university', label: l('Их, дээд сургууль / коллеж', 'University / college') },
  { id: 'province', label: l('Бусад аймаг / Улаанбаатар', 'Other province / Ulaanbaatar') },
  { id: 'independent', label: l('Бие даасан', 'Independent') },
];
export const affiliationLabel = (a: Affiliation): L => AFFILIATIONS.find((x) => x.id === a)?.label ?? l(a, a);

export const SKILLS: { id: Skill; label: L }[] = [
  { id: 'Frontend', label: l('Frontend', 'Frontend') },
  { id: 'Backend', label: l('Backend', 'Backend') },
  { id: 'Design', label: l('Дизайн', 'Design') },
  { id: 'AI', label: l('AI', 'AI') },
  { id: 'Data', label: l('Өгөгдөл', 'Data') },
  { id: 'Testing', label: l('Тест', 'Testing') },
  { id: 'Pitch', label: l('Илтгэл', 'Pitch') },
  { id: 'Research', label: l('Судалгаа', 'Research') },
  { id: 'Hardware', label: l('Hardware', 'Hardware') },
  { id: 'Electronics', label: l('Электроник', 'Electronics') },
  { id: '3D', label: l('3D загвар', '3D modelling') },
  { id: 'Business', label: l('Бизнес', 'Business') },
  { id: 'Video', label: l('Видео', 'Video') },
];
export const skillLabel = (s: Skill): L => SKILLS.find((x) => x.id === s)?.label ?? l(s, s);

export const RUBRIC: { id: CriterionId; label: L; max: number; hint: L }[] = [
  { id: 'prototype', label: l('Прототип ба нотолгоо', 'Prototype & evidence'), max: 30, hint: l('Ажилладаг хэсэг, туршилт, бодит нотолгоо', 'Working parts, tests, real evidence') },
  { id: 'innovation', label: l('Шинэлэг байдал', 'Innovation'), max: 25, hint: l('Санааны шинэлэг, өвөрмөц шийдэл', 'Fresh idea, original solution') },
  { id: 'value', label: l('Асуудал ба үнэ цэнэ', 'Problem & value'), max: 20, hint: l('Бодит хэрэгцээ, хэнд ямар ач тустай', 'A real need — who benefits and how') },
  { id: 'feasibility', label: l('Хэрэгжих боломж', 'Feasibility'), max: 15, hint: l('Цаашид хөгжүүлэх, ашиглах бодит байдал', 'Realistic path to keep building and using it') },
  { id: 'demo', label: l('Танилцуулга', 'Presentation'), max: 10, hint: l('Ойлгомжтой, цаг баримталсан демо', 'Clear demo that keeps to time') },
];
export const RUBRIC_TOTAL = RUBRIC.reduce((a, r) => a + r.max, 0); // 100

export const CONDITIONS: { id: Condition; label: L }[] = [
  { id: 'good', label: l('Хэвийн', 'Good') },
  { id: 'check', label: l('Шалгах шаардлагатай', 'Needs a check') },
  { id: 'damaged', label: l('Гэмтэлтэй', 'Damaged') },
];

export const PRESET_NAMES = ['Builder A', 'Builder Q7', 'Builder M3'] as const;

/** Preset fictional team names (bilingual so the team reads naturally in either language). */
export const PRESET_TEAM_NAMES: L[] = [
  l('Шинэ Гэрэл', 'New Light'),
  l('Төмөр Зам Лаб', 'Railway Lab'),
  l('Хар Ус Код', 'Black Water Code'),
  l('Салхин Хэлхээ', 'Wind Circuit'),
];

export interface ScheduleItem {
  time: string;
  title: L;
  detail: L;
  kind: 'ops' | 'build' | 'break' | 'stage';
}

// Proposed default day (MASTER_CONTEXT §5) — subject to confirmation.
export const SCHEDULE: ScheduleItem[] = [
  { time: '07:30', title: l('Crew бэлтгэл', 'Crew setup'), detail: l('Танхим, цахилгаан, Wi-Fi, check-in ширээ бэлэн болгоно', 'Hall, power, Wi-Fi and check-in desks get ready'), kind: 'ops' },
  { time: '08:00', title: l('QR check-in ба merch', 'QR check-in and merch'), detail: l('Тасалбараа уншуулж, бэйж, футболкоо авна', 'Scan your ticket, collect your badge and T-shirt'), kind: 'ops' },
  { time: '08:30', title: l('Нээлт ба дүрэм', 'Opening and rules'), detail: l('Аюулгүй ажиллагаа, шүүлтийн шалгуур, чиглэлүүд', 'Safety, judging criteria, tracks'), kind: 'stage' },
  { time: '09:00', title: l('Бүтээж эхэлнэ', 'Building starts'), detail: l('Баг бүр өөрийн ширээнд; ментор, maker zone нээлттэй', 'Every team at its own table; mentors and maker zone open'), kind: 'build' },
  { time: '12:00', title: l('Өдрийн хоол', 'Lunch'), detail: l('Харшлын мэдээлэлтэй хоол (санхүүжилтээс хамаарна)', 'Allergy-labelled meals (depends on funding)'), kind: 'break' },
  { time: '13:00', title: l('Бүтээлт үргэлжилнэ', 'Building continues'), detail: l('Тоног төхөөрөмжийн зээл, ментор зөвлөгөө', 'Equipment loans, mentor advice'), kind: 'build' },
  { time: '16:00', title: l('Илгээлт хаагдана', 'Submissions close'), detail: l('Төслийн илгээлт түгжигдэнэ', 'Project submissions lock'), kind: 'ops' },
  { time: '16:15', title: l('Экспо ба шүүлт', 'Expo and judging'), detail: l('Шүүгчид ширээ бүрээр зэрэг үнэлнэ', 'Judges review table by table in parallel'), kind: 'stage' },
  { time: '18:00', title: l('Оройн хоол', 'Dinner'), detail: l('Амралт, экспо үргэлжилнэ', 'Break; the expo continues'), kind: 'break' },
  { time: '18:30', title: l('Финалистууд', 'Finalists'), detail: l('Чиглэл бүрийн шилдэг баг тайзан дээр', 'The best team of each track on stage'), kind: 'stage' },
  { time: '19:30', title: l('Шагнал гардуулах', 'Awards'), detail: l('Санхүүжилт батлагдсан тохиолдолд л шагналын сан зарлана', 'A prize fund is announced only if funding is confirmed'), kind: 'stage' },
  { time: '20:00', title: l('Check-out', 'Check-out'), detail: l('Аюулгүй тарах, бага насныхныг хүлээлгэж өгөх', 'Safe dismissal; minors handed over to guardians'), kind: 'ops' },
];

export interface TourStep {
  href: string;
  title: L;
  role: L;
  instruction: L;
  proves: L;
}

// Mirrors HTD_HANDOFF/03_PLATFORM/DEMO_SCENARIO.md (5-minute meeting demo).
export const TOUR_STEPS: TourStep[] = [
  {
    href: '/',
    title: l('Нүүр хуудас', 'Homepage'),
    role: l('Олон нийт', 'Public'),
    instruction: l('Брэнд, танхимын формат, 3 чиглэл, merch-ийг гүйлгэж харуулна.', 'Scroll through the brand, onsite format, 3 tracks and merch.'),
    proves: l('Тодорхой концепц, итгэл төрүүлэх брэнд', 'A clear concept and a credible brand'),
  },
  {
    href: '/apply',
    title: l('Бүртгэлийн загвар', 'Application mock-up'),
    role: l('Өргөдөл гаргагч', 'Applicant'),
    instruction: l('Бэлэн профайл, ур чадвар, чиглэл сонгоод жишээ зөвшөөрлөөр илгээнэ.', 'Pick a preset profile, skills and a track, then submit with example consents.'),
    proves: l('Эмх цэгцтэй, хүртээмжтэй бүртгэл — бодит өгөгдөлгүй', 'Orderly, accessible registration — with no real data'),
  },
  {
    href: '/builder/team',
    title: l('Баг бүрдүүлэх', 'Team building'),
    role: l('Builder', 'Builder'),
    instruction: l('Баг үүсгээд санал болгосон гишүүнийг урина; нэгийг зөвшөөрч, нэгийг татгалзана.', 'Create a team and invite suggested members; one accepts, one declines.'),
    proves: l('Ур чадвар нөхсөн баг, насны хамгаалалт, 4 хүний дээд хязгаар', 'Complementary skills, age safeguard, 4-person cap'),
  },
  {
    href: '/crew/check-in',
    title: l('QR check-in', 'QR check-in'),
    role: l('Crew', 'Crew'),
    instruction: l('Builder A-ийн QR токеныг уншуулж, давхар оролтыг шалгаад merch олгоно.', "Scan Builder A's QR token, test a duplicate scan, then hand out merch."),
    proves: l('Үйл ажиллагааны хяналт, нэг эх сурвалж', 'Operational control from one source of truth'),
  },
  {
    href: '/builder/submit',
    title: l('Төсөл илгээх', 'Project submission'),
    role: l('Builder', 'Builder'),
    instruction: l('Жишээ төсөл бөглөж (код эсвэл биет прототип) илгээнэ.', 'Fill in an example project (code or physical prototype) and submit it.'),
    proves: l('Програмчлалаас гадна бодит прототипууд', 'Real prototypes, not only software'),
  },
  {
    href: '/judge',
    title: l('Хүний шүүлт', 'Human judging'),
    role: l('Шүүгч', 'Judge'),
    instruction: l('5 шалгуураар оноо өгч, AI симуляц оноонд нөлөөлөхгүйг харуулаад түгжинэ.', 'Score 5 criteria, show the AI simulation adds no points, then lock.'),
    proves: l('Шударга, ил тод хүний шүүлт', 'Fair, transparent human judging'),
  },
  {
    href: '/organizer',
    title: l('Зохион байгуулагч', 'Organizer'),
    role: l('Зохион байгуулагч', 'Organizer'),
    instruction: l('Тоонууд шинэчлэгдсэн, батлах шат PENDING байгааг харуулна.', 'Show the updated numbers and that every approval gate is PENDING.'),
    proves: l('Хяналт, аюулгүй байдал; зөвшөөрөл, санхүүжилт хэрэгтэй', 'Control and safety; permission and funding still needed'),
  },
];

export const APPROVAL_GATES: { id: string; label: L; detail: L }[] = [
  { id: 'permission', label: l('Албан ёсны дэмжлэг, зөвшөөрөл', 'Official support and permission'), detail: l('ЗДТГ, боловсролын байгууллагаас бичгээр', 'In writing from the governor’s office and education bodies') },
  { id: 'venue', label: l('Танхим ба тоног төхөөрөмж', 'Venue and equipment'), detail: l('Хүчин чадал, галын гарц, Arduino зээлийн акт', 'Capacity, fire exits, Arduino loan agreement') },
  { id: 'safeguarding', label: l('Хүүхэд хамгаалал, аюулгүй байдал', 'Child safeguarding and safety'), detail: l('Насанд хүрсэн хариуцагч, анхны тусламж', 'Responsible adults, first aid') },
  { id: 'consent', label: l('Асран хамгаалагчийн зөвшөөрлийн журам', 'Guardian consent procedure'), detail: l('Насны бүлгийн дүрэм, зураг авалтын зөвшөөрөл', 'Age-band rules, photo consent') },
  { id: 'funding', label: l('Санхүүжилт ба шагналын сан', 'Funding and prize fund'), detail: l('Бэлэн/in-kind гэрээ, татвар, нэхэмжлэл', 'Cash/in-kind agreements, tax, invoicing') },
  { id: 'registration', label: l('Бодит бүртгэл нээх', 'Opening real registration'), detail: l('Аюулгүй backend, нууцлал, аудит батлагдсаны дараа', 'Only after a secure backend, privacy and audit are approved') },
];

export type { L, Text };
