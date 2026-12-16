// Fixed, owner-approved public facts for the HTD MCP tools. Plain data only: no database, no participant data.
// Every fact carries its approval status. Nothing here may be presented as confirmed funding or schedule.
import { z } from 'zod';

export const factStatus = z.enum(['approved', 'organizer_selected', 'pending_written_approval', 'planned']);
export type FactStatus = z.infer<typeof factStatus>;
export const bilingual = z.object({ mn: z.string(), en: z.string() });
type Bi = z.infer<typeof bilingual>;
const bi = (mn: string, en: string): Bi => ({ mn, en });

export const RULES_VERSION = 'htd-2027-rules-draft';
export const TIMEZONE = 'Asia/Ulaanbaatar';
export const MENTOR_SEATS = 20;
export const MENTOR_TEAM_CAP = 2;
export const MIN_VALID_SCORES = 3;
export const DEFAULT_TEAM_LIMIT = 40;
export const DEFAULT_SCHOOL_LIMIT = 8;

export const EVENT_FACTS: { key: string; label: Bi; value: Bi; status: FactStatus }[] = [
  {
    key: 'name',
    label: bi('Нэр', 'Name'),
    value: bi('HACK THE DARKHAN 2027 — санаачлагч ZEVQORA', 'HACK THE DARKHAN 2027 — initiated by ZEVQORA'),
    status: 'organizer_selected',
  },
  {
    key: 'date',
    label: bi('Огноо', 'Date'),
    value: bi('2027-03-13 (зохион байгуулагчийн сонгосон өдөр)', '2027-03-13 (organizer-selected date)'),
    status: 'organizer_selected',
  },
  {
    key: 'hours',
    label: bi('Цаг', 'Hours'),
    value: bi('Албан ёсны цагийг нийтлэгдсэн хөтөлбөрөөс шалгана уу.', 'Check the published programme for the official timings.'),
    status: 'pending_written_approval',
  },
  {
    key: 'venue',
    label: bi('Байр', 'Venue'),
    value: bi(
      'Дархан-Уул, 31 дүгээр ерөнхий боловсролын сургууль — байршил батлагдсан',
      'General Education School No. 31, Darkhan-Uul — venue approved',
    ),
    status: 'approved',
  },
  {
    key: 'student_seats',
    label: bi('Сурагчийн суудал', 'Student seats'),
    value: bi('100 сурагч', '100 students'),
    status: 'approved',
  },
  {
    key: 'mentor_slots',
    label: bi('Менторын суудал', 'Mentor slots'),
    value: bi('20 ментор, сурагчийн суудлаас тусдаа', '20 mentors, separate from student seats'),
    status: 'planned',
  },
  { key: 'judges', label: bi('Шүүгч', 'Judges'), value: bi('5 шүүгч', '5 judges'), status: 'planned' },
  { key: 'staff', label: bi('Ажилтан', 'Staff'), value: bi('ойролцоогоор 25 ажилтан', 'about 25 staff'), status: 'planned' },
  {
    key: 'core_attendees',
    label: bi('Зохион байгуулах багийг оролцуулсан тоо', 'Attendees including the event team'),
    value: bi('Сурагч, ментор, шүүгч, ажилтан нийлээд ойролцоогоор 150 (төлөвлөлтийн тоо)', 'About 150 including students, mentors, judges and staff (planning estimate)'),
    status: 'planned',
  },
  {
    key: 'visitors',
    label: bi('Зочид', 'Visitors'),
    value: bi('Зочдын тоог байрны багтаамжаар тусад нь хязгаарлана', 'Visitors are limited separately by venue capacity'),
    status: 'planned',
  },
];

export const CATEGORIES: { id: 'digital' | 'engineering' | 'open'; mn: string; en: string; status: FactStatus }[] = [
  { id: 'digital', mn: 'Дижитал ба AI', en: 'Digital & AI', status: 'organizer_selected' },
  { id: 'engineering', mn: 'Шинэ бүтээл ба инженерчлэл', en: 'Invention & Engineering', status: 'organizer_selected' },
  { id: 'open', mn: 'Нээлттэй инноваци', en: 'Open Innovation', status: 'organizer_selected' },
];

export const AWARDS: { id: string; mn: string; en: string; amountMnt: number; status: FactStatus }[] = [
  { id: 'grand', mn: 'Тэргүүн шагнал', en: 'Grand prize', amountMnt: 800_000, status: 'planned' },
  { id: 'digital', mn: 'Дижитал ба AI чиглэлийн шагнал', en: 'Digital & AI category award', amountMnt: 400_000, status: 'planned' },
  { id: 'engineering', mn: 'Шинэ бүтээл ба инженерчлэлийн шагнал', en: 'Invention & Engineering category award', amountMnt: 400_000, status: 'planned' },
  { id: 'open', mn: 'Нээлттэй инновацийн шагнал', en: 'Open Innovation category award', amountMnt: 400_000, status: 'planned' },
];

export const AWARD_NOTE = bi(
  'Шагналын сан төлөвлөгөөний шатанд байгаа бөгөөд санхүүжилт баталгаажаагүй. Нэг баг давхар мөнгөн шагнал авахгүй.',
  'Prizes are planned, not guaranteed funding. No team receives a duplicate cash award.',
);

export const RULES: { id: string; mn: string; en: string }[] = [
  { id: 'eligibility', mn: 'Оролцогч нь 18 нас хүрээгүй, шаардлага хангасан орон нутгийн ерөнхий боловсролын сургуулийн сурагч байна. Хууль ёсны төлөөлөгчийн зөвшөөрлийг сургуулиар дамжуулан шалгана.', en: 'Builders are under-18 students of eligible local general-education schools. Legal guardian consent is verified through the school.' },
  { id: 'school_quota', mn: 'Нэг сургуулиас хамгийн ихдээ 8 сурагч батлагдана.', en: 'At most 8 confirmed students per school.' },
  { id: 'team_size', mn: 'Баг 1–4 сурагчтай.', en: 'Teams have 1–4 students.' },
  { id: 'team_limit', mn: 'Нийт багийн тоо хамгийн ихдээ 40.', en: 'At most 40 teams in total.' },
  { id: 'one_team', mn: 'Нэг сурагч нэг идэвхтэй багт байж, нэг төсөл илгээнэ.', en: 'One active team and one submission per student.' },
  { id: 'originality', mn: 'Санаагаа урьдчилж бодож болно; гэхдээ үндсэн бүтээлийн ажлыг тэмцээний үеэр хийж, өмнөх материал болон хиймэл оюуны хэрэглээг мэдүүлнэ.', en: 'Prior ideas are allowed, but the core work must be done at the event and prior material and AI use must be disclosed.' },
  { id: 'mentor_cap', mn: 'Нэг ментор хамгийн ихдээ 2 багт зөвлөнө.', en: 'A mentor supports at most two teams.' },
  { id: 'judges', mn: '5 шүүгч үнэлнэ. Төсөл бүр дор хаяж 3 хүчинтэй, хараат бус үнэлгээ авна.', en: 'Five judges. Each project needs at least 3 valid independent scores.' },
  { id: 'criteria', mn: '100 онооны жинлэсэн шалгуур: 20 / 25 / 15 / 25 / 15.', en: '100 weighted points: 20 / 25 / 15 / 25 / 15.' },
  { id: 'conflicts', mn: 'Ашиг сонирхлын зөрчлийг бүртгэж, тухайн шүүгчийн үнэлгээг хасна.', en: 'Conflicts of interest are recorded and the conflicted score is excluded.' },
  { id: 'stages', mn: 'Эхлээд EXPO лангууны үнэлгээ, дараа нь чиглэл бүрээс хамгийн ихдээ 2 финалист.', en: 'EXPO booth round first, then up to two finalists per category.' },
  { id: 'pitch', mn: 'Финалд 5 минутын илтгэл, 3 минутын асуулт хариулт.', en: 'Finals: 5-minute pitch and 3-minute Q&A.' },
  { id: 'awards', mn: 'Нэг тэргүүн шагнал ба чиглэл бүрт нэг шагнал. Давхар мөнгөн шагнал олгохгүй.', en: 'One grand prize and one award per category. No duplicate cash award.' },
];

export type GuideRole = 'builder' | 'mentor';
export const GUIDES: Record<GuideRole, { title: Bi; steps: Bi[] }> = {
  builder: {
    title: bi('Оролцогч (Builder) бүртгүүлэх заавар', 'Builder registration guide'),
    steps: [
      bi('Бүртгэл нээлттэй эсэхийг эвентийн хуудаснаас шалгана. Хаалттай үед хүсэлт илгээх боломжгүй.', 'Check on the event page whether registration is open. While closed, applications cannot be sent.'),
      bi('«Builder · Оролцогч»-ийг сонгож, хаяг үүсгэн, цахим шуудангаа баталгаажуулж нэвтэрнэ.', 'Choose “Builder”, create an account, verify your email and sign in.'),
      bi('Зөвхөн 18 нас хүрээгүй, шаардлага хангасан орон нутгийн ерөнхий боловсролын сургуулийн сурагч хүсэлт гаргана. Нэг сургуулиас хамгийн ихдээ 8 сурагч батлагдана.', 'Only under-18 students of eligible local general-education schools may apply. At most 8 students per school are confirmed.'),
      bi('Долоон алхамтай маягтыг бөглөнө: үндсэн мэдээлэл, ур чадвар, танилцуулга, багийн сонголт, подволкны хэмжээ, дүрэм, эцсийн нягтлалт. Ангилал бүртгэлийн үед сонгохгүй. Танилцуулгад утас, цахим хаяг зэрэг хувийн мэдээлэл бичихгүй.', 'Complete the seven steps (basics, skills, introduction, team preference, T-shirt size, rules, final review). No project category is chosen at registration. Do not put phone numbers or email addresses in your intro.'),
      bi('Дүрэм, нууцлалын нөхцөлтэй танилцаж «Хүсэлт илгээх»-ийг дарна. Хүсэлт илгээсэн нь оролцох эрх батлагдсан гэсэн үг биш.', 'Read the rules and privacy terms and send the application. Sending it does not confirm a seat.'),
      bi('Хууль ёсны төлөөлөгчийн зөвшөөрлийг сургуулийн хариуцсан багшаар дамжуулан шалгуулна. Зөвшөөрөл баталгаажаагүй бол суудал олгогдохгүй.', 'Legal guardian consent is verified through the responsible school teacher. No seat is held until consent is verified.'),
      bi('Эрх батлагдсаны дараа 1–4 сурагчтай баг үүсгэх эсвэл нэгдэнэ. Нэг сурагч нэг идэвхтэй багт байж, нэг төсөл илгээнэ.', 'After confirmation, create or join a team of 1–4 students. One active team and one submission per student.'),
      bi('«QR код авах»-аар тасалбараа гаргаж, арга хэмжээний өдөр ажилтанд үзүүлнэ. Бусдад дамжуулахгүй.', 'Get your QR ticket and show it to staff on the day. Do not share it.'),
      bi('Санаагаа урьдчилж бодож болно; үндсэн ажлыг тэмцээний үеэр хийж, өмнөх материал болон хиймэл оюуны хэрэглээг мэдүүлнэ.', 'You may think about ideas in advance; do the core work at the event and disclose prior material and AI use.'),
    ],
  },
  mentor: {
    title: bi('Менторын бүртгэлийн заавар', 'Mentor registration guide'),
    steps: [
      bi('«Mentor · Ментор»-ыг сонгож, цахим шуудангаа баталгаажуулна. Ментор нь насанд хүрсэн (18+) байна.', 'Choose “Mentor” and verify your email. Mentors must be adults (18+).'),
      bi('«Менторын хүсэлт»-д энгэрийн үнэмлэхийн нэр, зөвлөх ур чадвар, туршлагаа бөглөж, насанд хүрсэн гэдгээ болон дүрмийг зөвшөөрнө.', 'In the mentor request, enter your badge name, skills and experience, and confirm you are an adult and accept the rules.'),
      bi('Менторын 20 суудал сурагчийн 100 суудлаас тусдаа. Хүсэлт хүлээн авсан нь эрх нээгдсэн гэсэн үг биш; зохион байгуулагч нас, тохироо, хамгааллын нөхцөлийг шалгана.', 'The 20 mentor slots are separate from the 100 student seats. A received request is not access; organizers check age, fit and safeguarding.'),
      bi('Эрх бүхий ажилтнаас хувийн урилга авсны дараа хоёр алхамт баталгаажуулалтаа идэвхжүүлж урилгаа зөвшөөрнө.', 'After a personal invitation from authorised staff, enable two-step verification and accept it.'),
      bi('Нэг ментор хамгийн ихдээ 2 багт зөвлөнө. Өөрийн зөвлөсөн багийг шүүхгүй.', 'A mentor supports at most two teams and never judges a team they mentored.'),
      bi('Хүүхдийн мэдээлэл шаардахгүй, зөвшөөрөлгүй хувийн холбоо үүсгэхгүй. Тэмдэглэлд хүүхдийн нууц мэдээлэл оруулахгүй.', 'Do not request children’s data or create unapproved private contact. Keep children’s private data out of notes.'),
    ],
  },
};
