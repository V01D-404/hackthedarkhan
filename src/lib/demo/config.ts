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
  monthLabel: l('2027 оны 3-р сар', 'March 2027'),
  dateStatus: l('Огноо, байршил баталгаажаагүй', 'Date and venue not confirmed'),
  format: l('100% танхимаар', '100% onsite'),
  durationProposed: l('15 цаг (санал)', '15 hours (proposed)'),
  defaultDay: l('07:00–22:00 (санал)', '07:00–22:00 (proposed)'),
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

// Official draft run of show (rules §8, docs/official-rules-2027.md) — a draft until the organizers record
// approval. `time` is the start of each block; a block runs until the next one starts (the last until 22:00).
export const SCHEDULE: ScheduleItem[] = [
  { time: '07:00', title: l('Ирц, нээлт, аюулгүй ажиллагаа', 'Check-in, opening and safety'), detail: l('QR ирц, нээлт, аюулгүй ажиллагааны зааварчилгаа, баг ба менторын хуваарилалт', 'QR check-in, opening, safety briefing, team and mentor allocation'), kind: 'ops' },
  { time: '08:00', title: l('Хөгжүүлэлт', 'Building'), detail: l('Тогтмол завсарлагатай. Ментор, тоног төхөөрөмжийн хэсэг нээлттэй', 'With regular breaks; mentors and the equipment desk are open'), kind: 'build' },
  { time: '12:00', title: l('Өдрийн хоол, амралт', 'Lunch and rest'), detail: l('Хоол, ус, амралт', 'Meal, water and rest'), kind: 'break' },
  { time: '13:00', title: l('Хөгжүүлэлт, турших, илгээх', 'Build, test and submit'), detail: l('Төслөө 16:15-аас өмнө онлайн ажлын орчинд илгээнэ', 'Submit the project in the online workspace before 16:15'), kind: 'build' },
  { time: '16:15', title: l('EXPO ширээ бэлдэх', 'EXPO table setup'), detail: l('Илгээсэн хувилбар царцна. Дугаартай ширээгээ бэлдэж, танилцуулгад бэлдэнэ', 'The submitted version is frozen; set up your numbered table and prepare to present'), kind: 'ops' },
  { time: '16:30', title: l('Нээлттэй EXPO, шүүлт', 'Open EXPO and judging'), detail: l('Шүүгчид маршрутаар ширээ бүрийг бие даан үнэлнэ', 'Judges follow routes and score every table independently'), kind: 'stage' },
  { time: '19:00', title: l('Оноо нэгтгэх, финалистууд', 'Score aggregation and finalists'), detail: l('Чиглэл бүрээс 2 хүртэл баг финалд шалгарна', 'Up to two teams per category reach the final'), kind: 'ops' },
  { time: '19:15', title: l('Финалын илтгэл', 'Final pitches'), detail: l('Баг бүр 5 минут илтгэж, 3 минут асуултад хариулна', 'Each finalist pitches for 5 minutes, then 3 minutes of Q&A'), kind: 'stage' },
  { time: '20:15', title: l('Оройн хоол, оноо баталгаажуулах', 'Dinner and score confirmation'), detail: l('Амралт. Шүүгчид оноогоо баталгаажуулна', 'Rest while judges confirm their scores'), kind: 'break' },
  { time: '21:00', title: l('Шагнал, хаалт', 'Awards and closing'), detail: l('Шагнал гардуулах, хаалт. Хүүхдийг зөвхөн зөвшөөрөгдсөн насанд хүрэгчид хүлээлгэн өгч, гарсныг бүртгэнэ', 'Awards and closing; children are handed only to an authorised adult and their check-out is recorded'), kind: 'stage' },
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
