// Role tutorials for HACK THE DARKHAN 2027. Plain data module (no 'use client'): imported by the
// server pages for metadata/static params and by the client view. Public guidance only — no secrets,
// no internal hosts, no real people. Every label in `labels` is quoted from the real V2 screens
// (src/features/event/portal.tsx, invite.tsx, src/app/event/page.live.tsx, /account); see the
// verification note in the hand-off before changing one.
import { l, type L } from '@/lib/i18n/core';

export type TutorialSlug = 'builder' | 'mentor' | 'team' | 'submit' | 'organizer' | 'judge' | 'mcp';
export type ExampleTone = 'pending' | 'success' | 'warning' | 'info' | 'neutral';

export interface TutorialStep {
  title: L;
  /** Public path or place in the interface where the step happens. */
  where: L;
  /** Exact on-screen labels, as written in the Mongolian interface. */
  labels: string[];
  /** Technical identifiers (tool names, commands) shown verbatim. */
  code?: string[];
  body: L;
  /** What the person should see when the step worked. */
  expect: L;
}

export interface Pitfall {
  title: L;
  body: L;
}

export interface ExampleRow {
  label: L;
  value: string;
}

export interface TutorialExample {
  /** Workspace name shown above the mock card (as in the portal header). */
  space: string;
  /** Heading of the mock screen (the portal's own tab title). */
  heading: string;
  status?: { tone: ExampleTone; text: string };
  rows: ExampleRow[];
  /** Buttons drawn in the mock, using real labels. They are not interactive. */
  actions?: string[];
  /** Pre-formatted block (MCP request/response). */
  code?: string;
  note?: L;
}

export interface Tutorial {
  slug: TutorialSlug;
  index: string;
  group: 'people' | 'staff';
  title: L;
  short: L;
  audience: L;
  /** Staff screens: needs an approved, email-verified, two-step protected account. */
  staff: boolean;
  /** Public path where the flow starts. */
  start: string;
  prerequisites: L[];
  steps: TutorialStep[];
  pitfalls: Pitfall[];
  example: TutorialExample;
}

export const EXAMPLE_LABEL = l('Зохиомол жишээ өгөгдөл — бодит хүн биш', 'Synthetic example data — not a real person');

export const CLOSED_NOTICE = {
  title: l('Бүртгэл одоогоор хаалттай', 'Registration is currently closed'),
  body: l(
    'Энэ заавар нь бүртгэл нээгдэхэд урьдчилан бэлдэхэд зориулагдсан. Бүртгэл нээгдсэн эсэхийг зөвхөн албан ёсны мэдэгдэл болон «Бүртгэл» хуудасны төлвөөс шалгана уу. Хаалттай үед маягтын оронд «Бүртгэл одоогоор хаалттай.» гэж харагдана.',
    'These guides help you prepare before registration opens. Check only official announcements and the status on the «Бүртгэл» page. While closed, the form is replaced by «Бүртгэл одоогоор хаалттай.»',
  ),
};

export const STAFF_NOTICE = l(
  'Ажилтны дэлгэц зөвхөн албан ёсоор зөвшөөрсөн, имэйлээ баталгаажуулсан, хоёр алхамт баталгаажуулалт идэвхжүүлсэн дансанд нээгдэнэ. Энэ хуудсанд зөвхөн нийтэд ил заавар байна: урилгын код, нууц үг, токен хэзээ ч бүү хуваалц.',
  'Staff screens open only for approved accounts with a verified email and two-step verification. This page holds public guidance only: never share invitation codes, passwords or tokens.',
);

/** The four states a builder request can be in. `ui` is the exact text the portal shows. */
export const STATES: { key: string; name: L; ui: string; tone: ExampleTone; body: L }[] = [
  {
    key: 'submitted',
    name: l('Хүсэлт илгээсэн', 'Request submitted'),
    ui: 'Хүсэлтийг хүлээн авлаа',
    tone: 'pending',
    body: l(
      'Хүсэлт хүлээн авсан, шалгалт хүлээгдэж байна. Энэ нь оролцох эрх батлагдсан гэсэн үг биш. Дахин илгээх шаардлагагүй.',
      'Your request arrived and awaits review. It is not an admission. Do not send it again.',
    ),
  },
  {
    key: 'accepted',
    name: l('Батлагдсан', 'Admitted'),
    ui: 'Оролцох эрх баталгаажсан',
    tone: 'success',
    body: l(
      'Зохион байгуулагч нас, сургууль, асран хамгаалагчийн зөвшөөрлийг сургуулиар дамжуулан шалгаж эрхийг баталсан. Одоо баг бүрдүүлж, QR тасалбар авна.',
      'Organizers checked age, school and guardian consent through the school. You can now form a team and get a QR ticket.',
    ),
  },
  {
    key: 'waitlist',
    name: l('Хүлээлгийн жагсаалт', 'Waitlisted'),
    ui: 'Хүлээлгийн жагсаалтад орлоо',
    tone: 'warning',
    body: l(
      'Нийт суудал эсвэл сургуулийн 8 сурагчийн квот дүүрсэн. Суудал чөлөөлөгдвөл дарааллаар нь шалгана. Дахин хүсэлт бүү илгээ — дугаар тань хадгалагдана.',
      'Seats or your school’s 8-student quota are full. Freed seats are offered in queue order. Do not re-apply — your number is kept.',
    ),
  },
  {
    key: 'closed',
    name: l('Бүртгэл хаалттай', 'Registration closed'),
    ui: 'Бүртгэл одоогоор хаалттай.',
    tone: 'neutral',
    body: l(
      'Маягт харагдахгүй, хүсэлт хүлээн авахгүй. Одоогийн бодит төлөв энэ.',
      'No form is shown and no requests are accepted. This is the current state.',
    ),
  },
];

/** Fixed event facts. Date is organizer-selected; venue written permission is pending; awards are planned. */
export const FACTS: { label: L; value: L; note?: L }[] = [
  { label: l('Огноо', 'Date'), value: l('2027.03.13 · 07:00–22:00 (15 цаг)', '13 Mar 2027 · 07:00–22:00 (15 hours)'), note: l('Зохион байгуулагчийн сонгосон огноо', 'Organizer-selected date') },
  { label: l('Байр', 'Venue'), value: l('Дархан-Уул, ЕБС-ийн 31 дүгээр сургууль', 'School No. 31, Darkhan-Uul'), note: l('Бичгээр өгөх зөвшөөрөл хүлээгдэж байна', 'Written permission pending') },
  { label: l('Суудал', 'Seats'), value: l('150 сурагч · тусдаа 20 ментор · 5 шүүгч · ~25 ажилтан', '150 students · 20 separate mentors · 5 judges · ~25 staff'), note: l('Нийт ~200 үндсэн оролцогч', '~200 core attendees') },
  { label: l('Баг', 'Teams'), value: l('1–4 сурагч · дээд тал нь 40 баг', '1–4 students · at most 40 teams'), note: l('Нэг сургуулиас 8 хүртэл батлагдсан сурагч', 'Up to 8 confirmed students per school') },
  { label: l('Чиглэл', 'Categories'), value: l('Дижитал ба AI · Шинэ бүтээл ба инженерчлэл · Нээлттэй инноваци', 'Digital & AI · Invention & Engineering · Open Innovation') },
  { label: l('Шагнал', 'Awards'), value: l('Тэргүүн шагнал 800,000₮ · чиглэл бүрд 400,000₮', 'Grand prize 800,000₮ · 400,000₮ per category'), note: l('Төлөвлөсөн, баталгаагүй. Нэг төсөлд давхар мөнгөн шагнал олгохгүй.', 'Planned, not guaranteed. No project receives two cash awards.') },
];

export const TUTORIALS: Tutorial[] = [
  {
    slug: 'builder',
    index: '01',
    group: 'people',
    title: l('Builder-ээр бүртгүүлэх', 'Register as a builder'),
    short: l('Сурагч хаяг үүсгэж, дөрвөн алхамт хүсэлт илгээн, эрх батлагдсаны дараа QR тасалбар авах.', 'A student creates an account, sends the four-step request and gets a QR ticket once admitted.'),
    audience: l(
      'Дархан-Уулын шаардлага хангасан орон нутгийн ерөнхий боловсролын сургуульд сурдаг, 18 нас хүрээгүй сурагч. Их, дээд сургуулийн оюутан оролцохгүй.',
      'Students under 18 at an eligible local general-education school in Darkhan-Uul. University students cannot take part.',
    ),
    staff: false,
    start: '/event?apply=builder',
    prerequisites: [
      l('Өөрийн имэйл хаяг — баталгаажуулах холбоос ирнэ.', 'Your own email address — a verification link is sent to it.'),
      l('Хууль ёсны төлөөлөгч (эцэг, эх эсвэл асран хамгаалагч)-ийн бичгээр өгсөн зөвшөөрөл. Сургуулийн хариуцсан багшаар дамжуулан шалгуулна.', 'Written consent from your legal guardian, checked by organizers through your school’s responsible teacher.'),
      l('Сургуулийн бүтэн нэр, гол ур чадвар, 10–300 тэмдэгтийн товч танилцуулга.', 'Your school’s full name, main skill and a 10–300 character introduction.'),
      l('Бүртгэл нээгдсэн байх. Одоогоор хаалттай.', 'Registration must be open. It is closed now.'),
    ],
    steps: [
      {
        title: l('Бүртгэлийн хуудас нээж Builder-ийг сонгох', 'Open registration and choose Builder'),
        where: l('/event · «Бүртгэл»', '/event · «Бүртгэл»'),
        labels: ['Бүртгэл', 'Builder · Оролцогч'],
        body: l('Нүүр хуудаснаас «Бүртгэл» руу орж «Builder · Оролцогч»-ийг сонгоно.', 'From the home page open «Бүртгэл» and choose «Builder · Оролцогч».'),
        expect: l('«Builder · Оролцогч» тодорч, доор нь «Нэвтрэх», «Бүртгэл үүсгэх» товч харагдана.', '«Builder · Оролцогч» is highlighted with «Нэвтрэх» and «Бүртгэл үүсгэх» below.'),
      },
      {
        title: l('Хаяг үүсгэж имэйлээ баталгаажуулах', 'Create an account and verify your email'),
        where: l('/register → имэйл → /login', '/register → email → /login'),
        labels: ['Бүртгэл үүсгэх', 'Нэвтрэх'],
        body: l('Анх удаа бол «Бүртгэл үүсгэх»-ийг дарна. Имэйлд ирсэн холбоосоор хаягаа баталгаажуулаад «Нэвтрэх»-ээр орно.', 'First time? Press «Бүртгэл үүсгэх». Confirm the link sent to your email, then sign in with «Нэвтрэх».'),
        expect: l('«1/4 · Үндсэн мэдээлэл» гарчигтай маягт нээгдэнэ. Бүртгэл хаалттай үед оронд нь «Бүртгэл одоогоор хаалттай.» гэж гарна.', 'A form titled «1/4 · Үндсэн мэдээлэл» opens. While closed you see «Бүртгэл одоогоор хаалттай.» instead.'),
      },
      {
        title: l('1/4 · Үндсэн мэдээлэл', '1/4 · Basic details'),
        where: l('Маягтын 1-р алхам', 'Form step 1'),
        labels: ['Үндсэн мэдээлэл', 'Нэр', 'Сургууль', 'Батлагдсан жагсаалтаас сонгоно уу', 'Нас', '18 хүрээгүй', 'Дараах'],
        body: l('Нэрээ бичиж, сургуулиа батлагдсан жагсаалтаас сонгоно. «Нас» хэсэгт «18 хүрээгүй»-г сонгоно. Подволкны хэмжээ, Discord нэр заавал биш.', 'Enter your name and pick your school from the approved list. Pick «18 хүрээгүй» under «Нас». T-shirt size and Discord name are optional.'),
        expect: l('«Дараах» дарахад «2/4 · Ур чадвар ба миний танилцуулга» нээгдэнэ.', '«Дараах» moves you to «2/4 · Ур чадвар ба миний танилцуулга».'),
      },
      {
        title: l('2/4 · Ур чадвар ба танилцуулга', '2/4 · Skills and introduction'),
        where: l('Маягтын 2-р алхам', 'Form step 2'),
        labels: ['Ур чадвар ба миний танилцуулга', 'Миний ур чадвар', 'Өөрийн товч танилцуулга'],
        body: l('Нэг гол ур чадвар сонгож, юу бүтээх сонирхолтойгоо 10–300 тэмдэгтээр бичнэ. Утас, имэйл бичихгүй — танилцуулгыг зөвхөн зохион байгуулагч хянана.', 'Pick one main skill and write 10–300 characters about what you want to build. No phone or email — only organizers read it.'),
        expect: l('Хэт богино бол «Танилцуулгаа 10-аас доошгүй тэмдэгтээр бичнэ үү.» гэж гарна.', 'If too short you see «Танилцуулгаа 10-аас доошгүй тэмдэгтээр бичнэ үү.»'),
      },
      {
        title: l('3/4 · Багийн сонголт', '3/4 · Team choice'),
        where: l('Маягтын 3-р алхам', 'Form step 3'),
        labels: ['Багийн сонголт', 'Багаа хэрхэн бүрдүүлэх вэ?', 'Багтай', 'Ганцаараа', 'Баг хайж байна'],
        body: l('Багтай ирэх, ганцаараа оролцох эсвэл баг хайж байгаагаа сонгоно. Баг өөрөө эрх батлагдсаны дараа «Баг» хэсэгт үүснэ.', 'Choose whether you come with a team, alone, or are looking for one. The team itself is created later in «Баг».'),
        expect: l('«Дараах» дарахад «4/4 · Нягтлах» нээгдэнэ.', '«Дараах» opens «4/4 · Нягтлах».'),
      },
      {
        title: l('4/4 · Нягтлаад хүсэлт илгээх', '4/4 · Review and send'),
        where: l('Маягтын 4-р алхам', 'Form step 4'),
        labels: ['Нягтлах', 'Дүрэм, нууцлалын нөхцөлтэй танилцаж зөвшөөрлөө.', 'Хүсэлт илгээх'],
        body: l('Оруулсан мэдээллээ шалгаж, дүрэм ба нууцлалын нөхцөлийг уншаад тэмдэглэнэ. Дараа нь «Хүсэлт илгээх»-ийг дарна.', 'Check your answers, read the rules and privacy terms, tick the box, then press «Хүсэлт илгээх».'),
        expect: l('«Бүртгэл» хэсэгт «№ 12 · Хүсэлтийг хүлээн авлаа» хэлбэрээр дугаар, төлөв гарна. Энэ нь эрх батлагдсан гэсэн үг биш.', '«Бүртгэл» shows your number and state, e.g. «№ 12 · Хүсэлтийг хүлээн авлаа». This is not an admission.'),
      },
      {
        title: l('Асран хамгаалагчийн зөвшөөрлийг сургуулиар өгөх', 'Hand in guardian consent through your school'),
        where: l('Сургуулийн хариуцсан багш', 'Your school’s responsible teacher'),
        labels: ['Хүсэлтийг хүлээн авлаа', 'Оролцох эрх баталгаажсан', 'Багийн хэсэг'],
        body: l('Асран хамгаалагчийн бичгээр өгсөн зөвшөөрлийг сургуулийн хариуцсан багшид өгнө. Зохион байгуулагч сургуулиар дамжуулан шалгаад эрхийг батална.', 'Give your guardian’s written consent to the responsible teacher. Organizers verify it through the school and then admit you.'),
        expect: l('Батлагдвал төлөв «Оролцох эрх баталгаажсан» болж, «Багийн хэсэг» товч гарна.', 'Once admitted the state reads «Оролцох эрх баталгаажсан» and a «Багийн хэсэг» button appears.'),
      },
      {
        title: l('QR тасалбараа авах', 'Get your QR ticket'),
        where: l('«Бүртгэл» · «Нэвтрэх тасалбар»', '«Бүртгэл» · «Нэвтрэх тасалбар»'),
        labels: ['Нэвтрэх тасалбар', 'QR код авах', 'Ирц бүртгэгдсэн'],
        body: l('«Нэвтрэх тасалбар» доорх «QR код авах»-ыг дарна. Арга хэмжээний өдөр ирцийн ажилтанд үзүүлнэ. Тасалбараа бусдад бүү дамжуул.', 'Press «QR код авах» under «Нэвтрэх тасалбар». Show it to check-in staff on the day. Never pass it on.'),
        expect: l('QR зураг ба HTD-XXXX-XXXX-XXXX хэлбэрийн код гарна. Ирц авсны дараа «Ирц бүртгэгдсэн», гарахад «Гарсан нь бүртгэгдсэн» гэж харагдана.', 'A QR image and an HTD-XXXX-XXXX-XXXX code appear. After check-in it reads «Ирц бүртгэгдсэн»; after leaving, «Гарсан нь бүртгэгдсэн».'),
      },
    ],
    pitfalls: [
      { title: l('Насанд хүрсэн хүн Builder болохгүй', 'Adults cannot register as builders'), body: l('«Нас» хэсэгт «18 ба түүнээс дээш» сонговол маягт үргэлжлэхгүй: «Builder-ээр зөвхөн 18 нас хүрээгүй ерөнхий боловсролын сургуулийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.»', 'Choosing «18 ба түүнээс дээш» stops the form with «Builder-ээр зөвхөн 18 нас хүрээгүй ерөнхий боловсролын сургуулийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.» Adults apply as mentors.') },
      { title: l('Сургуулийн 9 дэх сурагч', 'The 9th student from one school'), body: l('Нэг сургуулиас 8 хүртэл сурагч батлагдана. 9 дэх сурагч хүлээлгийн жагсаалтад орж «Хүлээлгийн жагсаалтад орлоо» гэж харагдана.', 'At most 8 students per school are admitted. The 9th is waitlisted and sees «Хүлээлгийн жагсаалтад орлоо».') },
      { title: l('150 суудал дүүрсэн', 'All 150 seats are taken'), body: l('Шинэ хүсэлт хүлээлгийн жагсаалтад орно. Дахин бүү илгээ — дарааллын дугаар хадгалагдана.', 'New requests go to the waitlist. Do not resend — your queue number is kept.') },
      { title: l('Сургууль шаардлага хангахгүй', 'School not eligible'), body: l('Зөвхөн зөвшөөрөгдсөн орон нутгийн ерөнхий боловсролын сургуулийн сурагч оролцоно. Сургуулийнхаа нэрийг бүтэн, зөв бичнэ.', 'Only students of approved local general-education schools take part. Write your school’s full, correct name.') },
      { title: l('Зөвшөөрөл шалгагдаагүй', 'Consent not yet verified'), body: l('Асран хамгаалагчийн зөвшөөрөл шалгагдах хүртэл суудал түгжигдэхгүй, төлөв «Хүсэлтийг хүлээн авлаа» хэвээр байна.', 'Until consent is verified no seat is held and the state stays «Хүсэлтийг хүлээн авлаа».') },
      { title: l('Холбоо барих мэдээлэл бичсэн', 'Contact details in text'), body: l('Нэр, сургууль, танилцуулгад утас, имэйл бичвэл маягт зөвшөөрөхгүй.', 'The form refuses phone numbers or emails in name, school or introduction.') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Бүртгэл',
      status: { tone: 'pending', text: '№ 12 · Хүсэлтийг хүлээн авлаа' },
      rows: [
        { label: l('Нэр', 'Name'), value: 'Туршилт Сурагч' },
        { label: l('Сургууль', 'School'), value: 'Жишээ сургууль' },
        { label: l('Нас', 'Age'), value: '18 хүрээгүй' },
        { label: l('Миний ур чадвар', 'Skill'), value: 'Электроник' },
        { label: l('Багаа хэрхэн бүрдүүлэх вэ?', 'Team plan'), value: 'Баг хайж байна' },
      ],
      note: l('Шалгалтын дараа оролцох эрх баталгаажна.', 'Admission follows review.'),
    },
  },
  {
    slug: 'mentor',
    index: '02',
    group: 'people',
    title: l('Ментороор хүсэлт гаргах', 'Apply as a mentor'),
    short: l('Насанд хүрсэн мэргэжилтэн хүсэлт илгээж, шалгалт ба хувийн урилгаар менторын самбарт орох.', 'An adult expert applies, then enters the mentor desk after review and a personal invitation.'),
    audience: l(
      '18 нас хүрсэн, сурагчдад зөвлөх ур чадвартай хүн. Менторын 20 байр оролцогчийн 150 суудлаас тусдаа.',
      'Adults with skills to guide students. The 20 mentor slots are separate from the 150 student seats.',
    ),
    staff: false,
    start: '/event?apply=mentor',
    prerequisites: [
      l('18 нас хүрсэн байх.', 'You are 18 or older.'),
      l('Өөрийн имэйл хаяг ба баталгаажуулах апп (Google Authenticator, 1Password г.м.).', 'Your own email and an authenticator app (Google Authenticator, 1Password, etc.).'),
      l('Зөвлөх ур чадвар, туршлагын товч тайлбар (10–500 тэмдэгт).', 'A short description of your expertise (10–500 characters).'),
    ],
    steps: [
      {
        title: l('Mentor-ийг сонгож нэвтрэх', 'Choose Mentor and sign in'),
        where: l('/event?apply=mentor', '/event?apply=mentor'),
        labels: ['Mentor · Ментор', 'Нэвтрэх', 'Бүртгэл үүсгэх'],
        body: l('«Бүртгэл» хуудсанд «Mentor · Ментор»-ыг сонгоно. Хаяг үүсгэж эсвэл нэвтэрч, имэйлээ баталгаажуулна.', 'On «Бүртгэл» choose «Mentor · Ментор». Create an account or sign in and verify your email.'),
        expect: l('Нэвтэрсний дараа «Менторын хүсэлт» маягт гарна.', 'After sign-in the «Менторын хүсэлт» form appears.'),
      },
      {
        title: l('Маягтыг бөглөх', 'Fill in the form'),
        where: l('«Менторын хүсэлт»', '«Менторын хүсэлт»'),
        labels: ['Менторын хүсэлт', 'Энгэрийн үнэмлэх дээр хэвлэх нэр', 'Зөвлөх ур чадвар', 'Миний туршлага, багт хэрхэн туслах вэ?'],
        body: l('Үнэмлэх дээр хэвлэх нэр, зөвлөх ур чадвараа (Код, Дизайн, Электроник, Судалгаа, Илтгэл, AI) сонгож, туршлагаа бичнэ.', 'Enter the name to print on your badge, tick your skills (Код, Дизайн, Электроник, Судалгаа, Илтгэл, AI) and describe your experience.'),
        expect: l('Ур чадвар сонгоогүй бол «Ур чадвараа сонгоно уу.» гэж гарна.', 'Without a skill you see «Ур чадвараа сонгоно уу.»'),
      },
      {
        title: l('Нас ба дүрмийг баталж илгээх', 'Confirm age and rules, then send'),
        where: l('Маягтын доод хэсэг', 'Bottom of the form'),
        labels: ['Би 18 нас хүрсэн, дүрэм болон нууцлалын нөхцөлийг зөвшөөрч байна', 'Менторын хүсэлт илгээх'],
        body: l('Дүрэм, нууцлалын нөхцөлийг уншаад тэмдэглэж «Менторын хүсэлт илгээх»-ийг дарна.', 'Read the rules and privacy terms, tick the box and press «Менторын хүсэлт илгээх».'),
        expect: l('«Менторын хүсэлтийг хүлээн авлаа. Эрх нээгдээгүй.» гэсэн мэдэгдэл гарна.', 'You see «Менторын хүсэлтийг хүлээн авлаа. Эрх нээгдээгүй.»'),
      },
      {
        title: l('Шалгалтыг хүлээх', 'Wait for review'),
        where: l('Зохион байгуулагч', 'Organizers'),
        labels: ['Менторын хүсэлтийг хүлээн авлаа'],
        body: l('Зохион байгуулагч нас, мэргэжлийн тохироо, хамгааллын нөхцөлийг шалгаж, баталгаажсан дансыг урилгад зөвшөөрнө. Дахин илгээх шаардлагагүй.', 'Organizers check age, fit and safeguarding, then approve your verified account for an invitation. No need to apply again.'),
        expect: l('Энэ хугацаанд нэвтрэхэд ижил мэдэгдэл харагдана.', 'Signing in meanwhile shows the same notice.'),
      },
      {
        title: l('Хоёр алхамт баталгаажуулалт идэвхжүүлэх', 'Turn on two-step verification'),
        where: l('«Хувийн тохиргоо» (/account)', '«Хувийн тохиргоо» (/account)'),
        labels: ['Хувийн тохиргоо', 'Хоёр алхамт баталгаажуулалт', 'Тохируулах'],
        body: l('Дээд цэсний «Хувийн тохиргоо» руу орж «Хоёр алхамт баталгаажуулалт» хэсгийн «Тохируулах»-ыг дарж, аппаараа QR уншуулна.', 'Open «Хувийн тохиргоо», press «Тохируулах» under «Хоёр алхамт баталгаажуулалт» and scan the QR with your app.'),
        expect: l('Хэсэг «Идэвхтэй» гэж харагдана.', 'The section reads «Идэвхтэй».'),
      },
      {
        title: l('Хувийн урилгаа хүлээн авах', 'Accept your personal invitation'),
        where: l('/staff', '/staff'),
        labels: ['Урилгын код', 'Код шалгах', 'Ментор · Урилга', 'Урилга хүлээн авах'],
        body: l('Эрх бүхий ажилтнаас ирсэн кодыг «Урилгын код» талбарт оруулж «Код шалгах»-ыг дарна. Код дангаараа эрх олгохгүй — зөвшөөрсөн дансаар нэвтэрсэн байх ёстой.', 'Enter the code from authorised staff in «Урилгын код» and press «Код шалгах». A code alone grants nothing — you must be signed in with the approved account.'),
        expect: l('«Ментор · Урилга» гарчиг, дараа нь «Урилга хүлээн авах» товч гарна. Дарахад менторын самбар нээгдэнэ.', '«Ментор · Урилга» appears with «Урилга хүлээн авах». Pressing it opens the mentor desk.'),
      },
      {
        title: l('Хуваарилсан багуудаа харах', 'See your assigned teams'),
        where: l('«Ментор» · «Миний багууд»', '«Ментор» · «Миний багууд»'),
        labels: ['Миний багууд', 'Зохион байгуулагчид харагдах тэмдэглэл', 'Хадгалах', 'Миний мэргэшил'],
        body: l('Багийн нэр, лангууны дугаар, ур чадварыг харна. Тэмдэглэлд хүүхдийн хувийн мэдээлэл бичихгүй. «Миний мэргэшил»-д ур чадвараа шинэчилнэ.', 'See team name, booth number and skill. Never write a child’s personal details in notes. Update your skills in «Миний мэргэшил».'),
        expect: l('Хуваарилаагүй бол «Одоогоор баг хуваарилаагүй.» гэж гарна.', 'Without assignments you see «Одоогоор баг хуваарилаагүй.»'),
      },
    ],
    pitfalls: [
      { title: l('Менторын 20 байр дүүрсэн', 'All 20 mentor slots are full'), body: l('«Менторын 20 байр дүүрсэн. Дахин илгээх шаардлагагүй.» гэж харагдана.', 'You see «Менторын 20 байр дүүрсэн. Дахин илгээх шаардлагагүй.»') },
      { title: l('18 нас хүрээгүй', 'Under 18'), body: l('Ментор зөвхөн насанд хүрсэн хүн байна. Сурагч бол Builder-ээр бүртгүүлнэ.', 'Mentors must be adults. Students register as builders.') },
      { title: l('Хоёроос олон баг', 'More than two teams'), body: l('Нэг ментор дээд тал нь 2 багт хуваарилагдана. Гурав дахь багийг хуваарилахгүй.', 'A mentor is assigned at most two teams. A third is refused.') },
      { title: l('Урилгын код ажиллахгүй', 'Invitation code fails'), body: l('«Урилга, бүртгэл эсвэл хоёр алхамт баталгаажуулалтаа шалгана уу.» гэвэл хүчинтэй хугацаа (24 цаг), зөвшөөрсөн данс, хоёр алхамт баталгаажуулалтаа шалгана.', 'If you see «Урилга, бүртгэл эсвэл хоёр алхамт баталгаажуулалтаа шалгана уу.», check the 24-hour validity, the approved account and two-step verification.') },
      { title: l('Өөрийн зөвлөсөн баг', 'Your own team'), body: l('Шүүгчээр давхар ажиллавал өөрийн зөвлөсөн багийг шүүхгүй — ашиг сонирхлын зөрчил мэдэгдэж татгалзана.', 'If you also judge, never score a team you mentored — declare the conflict and recuse.') },
      { title: l('Хувийн холбоо', 'Private contact'), body: l('Сурагчтай зөвшөөрөлгүй хувийн чат, утасны холбоо үүсгэхгүй. Хүүхдийн мэдээлэл шаардахгүй.', 'No unapproved private chats or calls with students. Never ask for a child’s details.') },
    ],
    example: {
      space: 'Ментор',
      heading: 'Миний багууд',
      status: { tone: 'info', text: 'Ачаалал · 1/2 баг' },
      rows: [
        { label: l('Баг', 'Team'), value: 'Туршилт-07 · booth-12' },
        { label: l('Ур чадвар', 'Skill'), value: 'Электроник' },
        { label: l('Ментор', 'Mentor'), value: 'Жишээ Ментор' },
        { label: l('Зохион байгуулагчид харагдах тэмдэглэл', 'Note for organizers'), value: 'Тэжээлийн хэлхээг хамт шалгасан.' },
      ],
      actions: ['Хадгалах'],
    },
  },
  {
    slug: 'team',
    index: '03',
    group: 'people',
    title: l('Баг үүсгэх, нэгдэх', 'Create or join a team'),
    short: l('1–4 сурагчтай баг үүсгэх, нээлттэй баг хайж хүсэлт илгээх, урилга хүлээн авах.', 'Create a 1–4 student team, request to join an open team or accept an invitation.'),
    audience: l('Оролцох эрх нь батлагдсан Builder.', 'Admitted builders.'),
    staff: false,
    start: '/event?role=app&tab=team',
    prerequisites: [
      l('Төлөв «Оролцох эрх баталгаажсан» байх.', 'Your state reads «Оролцох эрх баталгаажсан».'),
      l('Багийн бүх гишүүн эрх нь батлагдсан сурагч байх.', 'Every member is an admitted student.'),
      l('Холбоо барих мэдээлэлгүй, богино багийн нэр.', 'A short team name without contact details.'),
    ],
    steps: [
      {
        title: l('Багийн хэсэгт орох', 'Open the team section'),
        where: l('«Оролцогч» · «Баг»', '«Оролцогч» · «Баг»'),
        labels: ['Багийн хэсэг', 'Баг'],
        body: l('«Бүртгэл» хэсгийн «Багийн хэсэг» товч эсвэл зүүн цэсний «Баг»-ийг дарна.', 'Press «Багийн хэсэг» on «Бүртгэл» or «Баг» in the side menu.'),
        expect: l('Ирсэн урилга, «Шинэ баг үүсгэх · 1–4 хүн», «Баг хайх» харагдана.', 'You see invitations, «Шинэ баг үүсгэх · 1–4 хүн» and «Баг хайх».'),
      },
      {
        title: l('Шинэ баг үүсгэх', 'Create a new team'),
        where: l('«Шинэ баг үүсгэх · 1–4 хүн»', '«Шинэ баг үүсгэх · 1–4 хүн»'),
        labels: ['Шинэ баг үүсгэх · 1–4 хүн', 'Багийн нэр', 'Хайж буй ур чадвар', 'Багаа хайлтад харуулж, хүсэлт авах', 'Баг үүсгэх'],
        body: l('Хэсгийг нээж багийн нэрээ бичнэ. Гишүүн хайж байгаа бол ур чадвар сонгоод хайлтад харуулах сонголтыг тэмдэглэнэ. «Баг үүсгэх»-ийг дарна.', 'Open it and enter a team name. Looking for members? Pick a skill and tick the search option. Press «Баг үүсгэх».'),
        expect: l('Багийн нэр гарчиг болж, «Гишүүд · № 12» гэж харагдана.', 'The team name becomes the heading with «Гишүүд · № 12».'),
      },
      {
        title: l('Нээлттэй баг хайж хүсэлт илгээх', 'Find an open team and request to join'),
        where: l('«Баг хайх»', '«Баг хайх»'),
        labels: ['Баг хайх', 'Нэгдэх хүсэлт', 'Хүсэлт илгээсэн'],
        body: l('Багийн нэрээр хайна. Жагсаалт ур чадвар, сул орон тоогоор эрэмбэлэгдэнэ. Тохирох багт «Нэгдэх хүсэлт» дарна.', 'Search by team name. The list is ordered by skill and free places. Press «Нэгдэх хүсэлт» on a team.'),
        expect: l('Товч «Хүсэлт илгээсэн» болж идэвхгүй болно. Нээлттэй баг байхгүй бол «Нээлттэй баг алга.»', 'The button turns into «Хүсэлт илгээсэн». With no open teams you see «Нээлттэй баг алга.»'),
      },
      {
        title: l('Урилга хүлээн авах', 'Accept an invitation'),
        where: l('«Баг» хэсгийн дээд хэсэг', 'Top of «Баг»'),
        labels: ['Урилга', 'Нэгдэх', 'Татгалзах'],
        body: l('Ирсэн урилга «Багийн нэр · Урилга» хэлбэрээр харагдана. «Нэгдэх» эсвэл «Татгалзах»-ыг сонгоно.', 'Invitations show as «team name · Урилга». Choose «Нэгдэх» or «Татгалзах».'),
        expect: l('Нэгдсэний дараа багийн нэр, гишүүдийн дугаар харагдана.', 'After joining you see the team name and member numbers.'),
      },
      {
        title: l('Багт ирсэн хүсэлтэд хариулах', 'Answer join requests'),
        where: l('Өөрийн багийн хуудас', 'Your team page'),
        labels: ['Гишүүд', 'Урих', 'Татгалзах'],
        body: l('Багт нэгдэх хүсэлт «№ дугаар» хэлбэрээр гарна. «Урих» дарвал гишүүнээр нэмэгдэнэ.', 'Requests appear as «№ number». «Урих» adds the student.'),
        expect: l('«Гишүүд» мөрөнд шинэ дугаар нэмэгдэнэ.', 'A new number joins the «Гишүүд» line.'),
      },
      {
        title: l('Ментороо харах', 'See your mentor'),
        where: l('Өөрийн багийн хуудас', 'Your team page'),
        labels: ['Ментор'],
        body: l('Зохион байгуулагч ментор хуваарилсны дараа нэр нь гарна. Нэг ментор 2 хүртэлх багт тусална.', 'The mentor’s name appears once organizers assign one. A mentor supports up to two teams.'),
        expect: l('«Ментор · Жишээ Ментор» маягаар харагдана.', 'Shown as e.g. «Ментор · Жишээ Ментор».'),
      },
    ],
    pitfalls: [
      { title: l('Баг 4 хүнтэй болсон', 'Team is full at 4'), body: l('Багт 4-өөс олон сурагч орохгүй. Дүүрсэн багт шинэ хүсэлт хүлээн авахгүй.', 'No team has more than four students; full teams take no new requests.') },
      { title: l('40 багийн хязгаар', 'The 40-team limit'), body: l('Нийт 40 баг бүрдсэний дараа шинэ баг үүсгэхгүй. Сул байртай нээлттэй багт нэгдэнэ.', 'Once 40 teams exist no new team can be created. Join an open team with free places.') },
      { title: l('Нэг идэвхтэй баг', 'One active team'), body: l('Сурагч нэг л идэвхтэй багт байна, нэг л төсөл илгээнэ.', 'A student belongs to one active team and has one submission.') },
      { title: l('Багийн нэрэнд холбоо барих мэдээлэл', 'Contact details in a team name'), body: l('«Холбоо барих мэдээлэлгүй богино нэр сонгоно уу.» гэвэл утас, имэйлгүй нэр сонгоно.', 'If you see «Холбоо барих мэдээлэлгүй богино нэр сонгоно уу.», choose a name without phone or email.') },
      { title: l('Эрх батлагдаагүй', 'Not admitted yet'), body: l('Эрх батлагдахаас өмнө «Баг» хэсэг харагдахгүй. Төлвөө «Бүртгэл» хэсгээс шалгана.', '«Баг» is hidden until you are admitted. Check your state on «Бүртгэл».') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Баг',
      status: { tone: 'success', text: 'Туршилт-07 · 1 сул байр' },
      rows: [
        { label: l('Гишүүд', 'Members'), value: '№ 12, № 15, № 21' },
        { label: l('Ментор', 'Mentor'), value: 'Жишээ Ментор' },
        { label: l('Ирсэн хүсэлт', 'Join request'), value: '№ 34' },
      ],
      actions: ['Урих', 'Татгалзах'],
    },
  },
  {
    slug: 'submit',
    index: '04',
    group: 'people',
    title: l('Төсөл илгээх', 'Submit a project'),
    short: l('Төслийн нэр, тайлбар, үр дүн, өмнөх материал ба AI хэрэглээгээ мэдүүлж, лангууны дугаараа авах.', 'Describe your project, results, prior material and AI use, then get your booth number.'),
    audience: l('Багтай, эрх нь батлагдсан Builder.', 'Admitted builders who are in a team.'),
    staff: false,
    start: '/event?role=app&tab=project',
    prerequisites: [
      l('Багтай байх. Багийн нэг гишүүн илгээхэд хангалттай — баг нэг л төсөл илгээнэ.', 'You are in a team. One member submits — a team has one submission.'),
      l('Зохион байгуулагч төсөл хүлээн авах цонхыг нээсэн байх.', 'Organizers have opened the submission window.'),
      l('Санаа, судалгааг урьдчилж бэлдэж болно. Үндсэн бүтээлийг арга хэмжээний үеэр хийнэ.', 'Ideas and research may be prepared in advance; the main build happens during the event.'),
    ],
    steps: [
      {
        title: l('«Төсөл илгээх» хэсгийг нээх', 'Open «Төсөл илгээх»'),
        where: l('«Оролцогч» · «Төсөл илгээх»', '«Оролцогч» · «Төсөл илгээх»'),
        labels: ['Төсөл илгээх'],
        body: l('Зүүн цэсний «Төсөл илгээх»-ийг дарна.', 'Press «Төсөл илгээх» in the side menu.'),
        expect: l('Цонх хаалттай бол «Төсөл хүлээн авах цонх хаалттай.» гэж гарна.', 'If the window is closed you see «Төсөл хүлээн авах цонх хаалттай.»'),
      },
      {
        title: l('Төслийн нэр', 'Project title'),
        where: l('«Төслийн нэр»', '«Төслийн нэр»'),
        labels: ['Төслийн нэр'],
        body: l('2–80 тэмдэгттэй, холбоо барих мэдээлэлгүй нэр бичнэ.', 'Write a 2–80 character title without contact details.'),
        expect: l('Талбар бөглөгдсөн, алдааны мэдэгдэлгүй.', 'Field filled, no error.'),
      },
      {
        title: l('Тайлбар ба мэдүүлэг', 'Description and disclosures'),
        where: l('«Төслийн тайлбар, үр дүн, AI ба өмнөх материалын хэрэглээ»', '«Төслийн тайлбар, үр дүн, AI ба өмнөх материалын хэрэглээ»'),
        labels: ['Төслийн тайлбар, үр дүн, AI ба өмнөх материалын хэрэглээ'],
        body: l('Дараах дарааллаар бичнэ: асуудал; шийдэл; бодит үр дүн (юу ажилладаг); чиглэл (Дижитал ба AI / Шинэ бүтээл ба инженерчлэл / Нээлттэй инноваци); арга хэмжээнээс өмнө бэлдсэн материал; ямар AI хэрэгслийг юунд ашигласан.', 'Write in this order: problem; solution; real results (what works); category (Digital & AI / Invention & Engineering / Open Innovation); material prepared before the event; which AI tools you used and for what.'),
        expect: l('4000 тэмдэгт хүртэл. «Дүрэм» хэсэгт: «AI ашиглаж болно. AI болон өмнө бэлтгэсэн материалаа төсөлдөө тодорхой дурдана уу.»', 'Up to 4000 characters. «Дүрэм» says AI is allowed if disclosed with prior material.'),
      },
      {
        title: l('Илгээх', 'Submit'),
        where: l('Маягтын доод товч', 'Form button'),
        labels: ['Төсөл илгээх', 'Үзэсгэлэн'],
        body: l('«Төсөл илгээх»-ийг дарна.', 'Press «Төсөл илгээх».'),
        expect: l('«Үзэсгэлэн» хэсэг нээгдэж, багийн нэр, booth-12 маягийн лангууны дугаар, төслийн нэр гарна.', '«Үзэсгэлэн» opens with your team, a booth number like booth-12 and the project title.'),
      },
      {
        title: l('EXPO ба финалд бэлдэх', 'Prepare for EXPO and the final'),
        where: l('«Үзэсгэлэн» · лангуу', '«Үзэсгэлэн» · booth'),
        labels: ['Үзэсгэлэн'],
        body: l('Бүх баг өөрийн лангуунд бүтээлээ үзүүлнэ. Шүүгчид лангуу бүрээр явж бие даан үнэлнэ. Чиглэл бүрээс 2 хүртэлх финалист тайзан дээр 5 минут илтгэж, 3 минут асуултад хариулна.', 'Every team demos at its booth; judges visit and score independently. Up to two finalists per category then pitch on stage for 5 minutes plus 3 minutes of Q&A.'),
        expect: l('Лангууны дугаар «Үзэсгэлэн» хэсэгт том үсгээр харагдана.', 'The booth number is shown large on «Үзэсгэлэн».'),
      },
    ],
    pitfalls: [
      { title: l('Цонх хаалттай', 'Window closed'), body: l('«Төсөл хүлээн авах цонх хаалттай.» гэвэл зохион байгуулагчийн зарласан цагийг хүлээнэ. Хугацаа дууссаны дараа хүлээн авахгүй.', 'If you see «Төсөл хүлээн авах цонх хаалттай.», wait for the announced time. Late submissions are not accepted.') },
      { title: l('Баг байхгүй', 'No team yet'), body: l('Багтай болоогүй бол «Эхлээд баг бүрдүүлэх» товч гарна.', 'Without a team you see «Эхлээд баг бүрдүүлэх».') },
      { title: l('Нэг төсөл', 'One submission'), body: l('Нэг сурагч нэг л багийн нэг төсөлд хамаарна. Давхар илгээхгүй.', 'Each student belongs to one team’s single submission. No duplicates.') },
      { title: l('Холбоо барих мэдээлэл', 'Contact details'), body: l('«Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.» гэвэл утас, имэйлийг устгана.', 'If you see «Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.», remove phone numbers and emails.') },
      { title: l('Мэдүүлэггүй AI ба өмнөх материал', 'Undisclosed AI or prior work'), body: l('Өмнөх материал, AI хэрэглээг нуух нь дүрмийн зөрчил. Шүүгчид мэдүүлгийг үнэлгээндээ харгалзана.', 'Hiding prior material or AI use breaks the rules; judges take disclosures into account.') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Үзэсгэлэн',
      status: { tone: 'success', text: 'booth-12' },
      rows: [
        { label: l('Баг', 'Team'), value: 'Туршилт-07' },
        { label: l('Төслийн нэр', 'Project'), value: 'Ухаалаг хүлэмж (жишээ)' },
        { label: l('Чиглэл', 'Category'), value: 'Шинэ бүтээл ба инженерчлэл' },
        { label: l('Өмнөх материал', 'Prior material'), value: 'Мэдрэгчийн судалгааны тэмдэглэл' },
        { label: l('AI хэрэглээ', 'AI use'), value: 'Кодын алдаа тайлбарлуулахад' },
      ],
    },
  },
  {
    slug: 'organizer',
    index: '05',
    group: 'staff',
    title: l('Зохион байгуулагч эвентийг удирдах', 'Run the event as an organizer'),
    short: l('Хүсэлт хянах, эрх батлах, ментор хуваарилах, үе шат удирдах, шүүлт ба дүн нийтлэлтийг хянах.', 'Review requests, admit builders, assign mentors, control phases and oversee judging and results.'),
    audience: l('Албан ёсоор томилогдсон зохион байгуулагч ба эрхийн удирдлагын админ.', 'Officially appointed organizers and access administrators.'),
    staff: true,
    start: '/event?role=org',
    prerequisites: [
      l('Зөвшөөрсөн, имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай данс.', 'An approved account with verified email and two-step verification.'),
      l('Админ «Хэрэглэгчийн эрх»-ээр олгосон «Зохион байгуулагч» эрх.', 'The «Зохион байгуулагч» role granted by an admin in «Хэрэглэгчийн эрх».'),
      l('Сургууль бүрийн хариуцсан багштай холбогдох баталсан журам.', 'The approved procedure for contacting each school’s responsible teacher.'),
    ],
    steps: [
      {
        title: l('Ажлын хэсгээ сонгох', 'Choose your workspace'),
        where: l('/event · дээд цэс', '/event · top menu'),
        labels: ['Зохион байгуулагч', 'Ажлын жагсаалт'],
        body: l('Нэвтэрнэ. Олон эрхтэй бол дээд цэснээс «Зохион байгуулагч»-ийг сонгоно.', 'Sign in. With several roles choose «Зохион байгуулагч» in the top menu.'),
        expect: l('Зүүн цэсэнд «Ажлын жагсаалт», «Хүсэлт», «Баг, ментор», «Шүүлт» зэрэг харагдана.', 'The side menu lists «Ажлын жагсаалт», «Хүсэлт», «Баг, ментор», «Шүүлт» and more.'),
      },
      {
        title: l('Хүсэлтийг хянаж эрх батлах', 'Review requests and admit'),
        where: l('«Хүсэлт»', '«Хүсэлт»'),
        labels: ['Хүсэлт', 'Хүсэлтийн дугаар, нэр, сургууль', 'Асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл, оролцох эрхийг сургуулиар дамжуулж шалгасан', 'Оролцох эрх батлах'],
        body: l('Дугаар, нэр, сургуулиар хайна. Нас, сургуулийн 8 сурагчийн квот, асран хамгаалагчийн зөвшөөрлийг сургуулиар дамжуулан шалгасны дараа тэмдэглэгээг хийж «Оролцох эрх батлах»-ыг дарна.', 'Search by number, name or school. After checking age, the school’s 8-student quota and guardian consent through the school, tick the box and press «Оролцох эрх батлах».'),
        expect: l('Мөрийн төлөв «Оролцох эрх баталгаажсан» болно.', 'The row state becomes «Оролцох эрх баталгаажсан».'),
      },
      {
        title: l('Менторын хүсэлт ба урилга', 'Mentor requests and invitations'),
        where: l('«Хүсэлт» · «Ментор · n/20»; «Эрхийн удирдлага»', '«Хүсэлт» · «Ментор · n/20»; «Эрхийн удирдлага»'),
        labels: ['Эрх хүлээж байна', 'Хэрэглэгчийн эрх', 'Урилгад зөвшөөрөх', 'Ажилтны урилга', 'Код үүсгэх'],
        body: l('Менторын жагсаалтаас нас, мэргэжил, хамгааллын нөхцөлийг шалгана. Админ «Хэрэглэгчийн эрх»-ээс дансыг «Урилгад зөвшөөрөх», дараа нь «Ажилтны урилга» → «Код үүсгэх»-ээр 24 цагийн код гаргаж зөвхөн тухайн хүнд дамжуулна.', 'Check age, fit and safeguarding in the mentor list. An admin approves the account with «Урилгад зөвшөөрөх» and creates a 24-hour code in «Ажилтны урилга» → «Код үүсгэх», shared only with that person.'),
        expect: l('«Код 24 цаг хүчинтэй. Зөвхөн зөвшөөрсөн хүмүүст дамжуулна уу.» гэсэн мэдэгдэл.', 'Notice: «Код 24 цаг хүчинтэй. Зөвхөн зөвшөөрсөн хүмүүст дамжуулна уу.»'),
      },
      {
        title: l('Ментор хуваарилах', 'Assign mentors'),
        where: l('«Баг, ментор»', '«Баг, ментор»'),
        labels: ['Баг, ментор', 'Ментор', 'Хуваарилаагүй', 'Хуваарилах'],
        body: l('Баг бүрийн «Ментор» жагсаалтаас сонгоно. «санал болгох» гэсэн тэмдэгтэй нь ур чадвар, ачааллаар тохирох ментор. Нэг ментор 2-оос олон багт хуваарилагдахгүй.', 'Pick from each team’s «Ментор» list. Entries marked «санал болгох» fit by skill and load. A mentor never gets more than two teams.'),
        expect: l('Хадгалсны дараа «Хадгаллаа.» гэж гарна.', '«Хадгаллаа.» confirms the save.'),
      },
      {
        title: l('Үе шатыг дарааллаар удирдах', 'Move through phases in order'),
        where: l('«Ажлын жагсаалт» · «Арга хэмжээ»', '«Ажлын жагсаалт» · «Арга хэмжээ»'),
        labels: ['Арга хэмжээ', 'Бүртгэл хаах', 'Эхлүүлэх', 'Төсөл хүлээн авах', 'Төсөл, төхөөрөмжийн захиалга хаах', 'Дуусгах'],
        body: l('Үе шатыг зөвхөн баталсан дарааллаар солино. Товч бүр баталгаажуулах асуулт гаргана.', 'Change phases only in the approved order. Each button asks for confirmation.'),
        expect: l('Жишээ нь «Арга хэмжээг эхлүүлэх үү?» гэсэн асуулт.', 'For example «Арга хэмжээг эхлүүлэх үү?»'),
      },
      {
        title: l('Ирцийг хянах', 'Oversee check-in'),
        where: l('«Ирц» · «Ирц бүртгэх»', '«Ирц» · «Ирц бүртгэх»'),
        labels: ['Ирц бүртгэх', 'Тасалбарын код', 'Бүртгэх', 'Ирц бүртгэлээ.', 'Ирц өмнө бүртгэгдсэн.'],
        body: l('Ирцийн ажилтан QR уншуулах эсвэл «Тасалбарын код»-ыг гараар оруулж «Бүртгэх»-ийг дарна. Интернэт тасарвал баталсан цаасан бүртгэл ба хүүхэд хүлээлгэн өгөх журмыг хэрэглэнэ.', 'Check-in staff scan the QR or type «Тасалбарын код» and press «Бүртгэх». If offline, use the approved paper log and child hand-over procedure.'),
        expect: l('«Ирц бүртгэлээ.» эсвэл давхар уншуулбал «Ирц өмнө бүртгэгдсэн.»', '«Ирц бүртгэлээ.», or «Ирц өмнө бүртгэгдсэн.» on a repeat scan.'),
      },
      {
        title: l('Шүүлтийн үе үүсгэж шүүгч томилох', 'Create a judging round and assign judges'),
        where: l('«Шүүлт»', '«Шүүлт»'),
        labels: ['Шүүлт', 'Шүүлтийн үе үүсгэх', 'Үүсгэх', 'Шүүлт нээх', 'Томилох'],
        body: l('Таван шалгуур: Асуудал 20, Шийдэл 25, Шинэлэг байдал 15, Хэрэгжилт 25, Танилцуулга 15 — нийт 100. Төсөл бүрд дор хаяж 3 хараат бус шүүгч томилно; ашиг сонирхлын зөрчилтэй шүүгчийг томилохгүй.', 'Five criteria: Асуудал 20, Шийдэл 25, Шинэлэг байдал 15, Хэрэгжилт 25, Танилцуулга 15 — 100 total. Assign at least three independent judges per project, never one with a conflict.'),
        expect: l('Төсөл бүрийн доор шүүгч · «Хүлээгдэж байна», «Дууссан» эсвэл «Татгалзсан».', 'Under each project: judge · «Хүлээгдэж байна», «Дууссан» or «Татгалзсан».'),
      },
      {
        title: l('Дүн нийтлэх (админ)', 'Publish results (admin)'),
        where: l('«Эрхийн удирдлага» · «Дүн нийтлэх»', '«Эрхийн удирдлага» · «Дүн нийтлэх»'),
        labels: ['Эрхийн удирдлага', 'Дүн нийтлэх', 'Дүн харуулах'],
        body: l('Бүх төсөл гурван хүчинтэй үнэлгээтэй, нийтлэх зөвшөөрөл тусад нь шалгагдсан үед л админ нийтэлнэ. Нэг төсөлд давхар мөнгөн шагнал олгохгүй.', 'Only an admin publishes, once every project has three valid scores and publication consent is checked. No project gets two cash awards.'),
        expect: l('Нийтэлсний дараа «Дүн харуулах» товч гарна.', 'After publishing a «Дүн харуулах» button appears.'),
      },
    ],
    pitfalls: [
      { title: l('Насанд хүрсэн Builder', 'Adult builder'), body: l('«18 ба түүнээс дээш» гэсэн хүсэлтийг оролцогчийн суудалд батлахгүй.', 'Never admit a «18 ба түүнээс дээш» request to a builder seat.') },
      { title: l('Сургуулийн 9 дэх сурагч', '9th student from a school'), body: l('Нэг сургуулиас 8 сурагч батлагдсан бол дараагийнх нь хүлээлгийн жагсаалтад орно.', 'With 8 admitted from one school, the next goes to the waitlist.') },
      { title: l('41 дэх баг', 'The 41st team'), body: l('40 баг бүрдсэн бол шинэ баг үүсэхгүй. Сурагчдыг сул байртай багт чиглүүлнэ.', 'At 40 teams no new team is created; guide students to teams with free places.') },
      { title: l('Ментор 2 багтай', 'Mentor already has two teams'), body: l('Гурав дахь багийг хуваарилах оролдлогыг хүлээн авахгүй. Өөр ментор сонгоно.', 'A third assignment is refused; pick another mentor.') },
      { title: l('Шүүгч татгалзсан', 'A judge recused'), body: l('Зөрчилтэй үнэлгээ дүнд орохгүй. Гурван хүчинтэй үнэлгээ бүрдэхийн тулд өөр шүүгч томилно.', 'Conflicted scores are excluded; assign another judge to reach three valid scores.') },
      { title: l('Урилгын код задарсан', 'Invitation code leaked'), body: l('«Код цуцлах»-ыг дарна. Өмнө олгосон эрх хэвээр үлдэх тул «Хэрэглэгчийн эрх»-ийг шалгана.', 'Press «Код цуцлах». Already granted roles remain, so review «Хэрэглэгчийн эрх».') },
    ],
    example: {
      space: 'Зохион байгуулагч',
      heading: 'Хүсэлт',
      status: { tone: 'pending', text: '№ 34 · Туршилт Сурагч · Хүсэлтийг хүлээн авлаа' },
      rows: [
        { label: l('Сургууль', 'School'), value: 'Жишээ сургууль' },
        { label: l('Багийн сонголт', 'Team plan'), value: 'Баг хайж байна' },
        { label: l('Ур чадвар', 'Skill'), value: 'Код' },
        { label: l('Шалгах', 'Check'), value: 'Асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл, оролцох эрхийг сургуулиар дамжуулж шалгасан' },
      ],
      actions: ['Оролцох эрх батлах', 'Татгалзах, эрх цуцлах'],
    },
  },
  {
    slug: 'judge',
    index: '06',
    group: 'staff',
    title: l('Шүүгч EXPO төслийг үнэлэх', 'Judge EXPO projects'),
    short: l('Лангуугаар явж, таван шалгуураар бие даан үнэлж, зөрчил байвал татгалзах.', 'Walk the booths, score five criteria independently and recuse on conflicts.'),
    audience: l('Урилгаар томилогдсон 5 шүүгч.', 'The five invited judges.'),
    staff: true,
    start: '/event?role=judge',
    prerequisites: [
      l('Урилга хүлээн авсан, имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай шүүгчийн данс.', 'A judge account that accepted its invitation, with verified email and two-step verification.'),
      l('Зохион байгуулагч танд төсөл томилсон байх.', 'Organizers have assigned you projects.'),
      l('Өөрийн хүүхэд, сурагч, зөвлөсөн багтай холбоотой эсэхээ урьдчилан бодох.', 'Know in advance whether you are linked to any team (your child, pupil or mentored team).'),
    ],
    steps: [
      {
        title: l('«Миний үнэлгээ»-г нээх', 'Open «Миний үнэлгээ»'),
        where: l('«Шүүгч» · «Миний үнэлгээ»', '«Шүүгч» · «Миний үнэлгээ»'),
        labels: ['Шүүгч', 'Миний үнэлгээ', 'Үнэлэх төсөл'],
        body: l('Нэвтэрч «Шүүгч» ажлын хэсгийг сонгоно.', 'Sign in and choose the «Шүүгч» workspace.'),
        expect: l('«Үнэлэх төсөл · 8» гэх мэт тоо гарна. Томилоогүй бол «Танд төсөл хуваарилаагүй.»', 'A count like «Үнэлэх төсөл · 8». Without assignments: «Танд төсөл хуваарилаагүй.»'),
      },
      {
        title: l('Шүүлтийн үеэ сонгох', 'Pick the round'),
        where: l('«Шүүлтийн үе»', '«Шүүлтийн үе»'),
        labels: ['Шүүлтийн үе'],
        body: l('EXPO болон финал тусдаа үе. Одоо үнэлж буй үеэ сонгоно.', 'EXPO and the final are separate rounds; pick the one you are scoring.'),
        expect: l('Тухайн үеийн төслүүд жагсана.', 'That round’s projects are listed.'),
      },
      {
        title: l('Лангуу хайх', 'Find the booth'),
        where: l('Хайлтын талбар', 'Search field'),
        labels: ['Баг, төсөл эсвэл лангууны дугаар'],
        body: l('«booth-12» гэж бичиж хайгаад тухайн лангуу руу очно.', 'Type «booth-12» and walk to that booth.'),
        expect: l('«booth-12 · Туршилт-07» гарчигтай карт.', 'A card headed «booth-12 · Туршилт-07».'),
      },
      {
        title: l('Зөрчил байвал татгалзах', 'Recuse on a conflict'),
        where: l('«Ашиг сонирхлын зөрчил мэдэгдэх»', '«Ашиг сонирхлын зөрчил мэдэгдэх»'),
        labels: ['Ашиг сонирхлын зөрчил мэдэгдэх', 'Шалтгаан', 'Шүүхээс татгалзах'],
        body: l('Багтай холбоотой бол шалтгаанаа товч бичээд «Шүүхээс татгалзах»-ыг дарна. Зөрчил бүртгэгдэж, үнэлгээ дүнд орохгүй.', 'If linked to the team, write a short reason and press «Шүүхээс татгалзах». The conflict is recorded and excluded.'),
        expect: l('Карт «Татгалзсан» гэж харагдана.', 'The card reads «Татгалзсан».'),
      },
      {
        title: l('Лангуунд үзэж оноо өгөх', 'Score at the booth'),
        where: l('Шалгуурын талбарууд', 'Criteria fields'),
        labels: ['Асуудал · 20%', 'Шийдэл · 25%', 'Шинэлэг байдал · 15%', 'Хэрэгжилт · 25%', 'Танилцуулга · 15%', 'Санал (заавал биш)'],
        body: l('Шалгуур бүрд 0–10 оноо. Жингээр 100 онооны дүн болно. Санал заавал биш.', 'Give 0–10 per criterion; weights turn it into a 100-point score. Comments are optional.'),
        expect: l('Талбар бүрд тоо орсон.', 'Every field holds a number.'),
      },
      {
        title: l('Ноорог хадгалах', 'Save a draft'),
        where: l('Картын доод товч', 'Card buttons'),
        labels: ['Ноорог хадгалах'],
        body: l('Дараагийн лангуу руу явахаас өмнө ноорог хадгална.', 'Save a draft before moving to the next booth.'),
        expect: l('«Хадгаллаа.»', '«Хадгаллаа.»'),
      },
      {
        title: l('Үнэлгээ батлах', 'Finalise the score'),
        where: l('Картын доод товч', 'Card buttons'),
        labels: ['Ашиг сонирхлын зөрчилгүй', 'Үнэлгээ батлах', 'Үнэлгээ баталгаажсан'],
        body: l('Бүх оноогоо шалгаж, «Ашиг сонирхлын зөрчилгүй»-г тэмдэглээд «Үнэлгээ батлах»-ыг дарна. Батласан оноог дур мэдэн өөрчлөхгүй.', 'Check every score, tick «Ашиг сонирхлын зөрчилгүй» and press «Үнэлгээ батлах». Locked scores are not changed at will.'),
        expect: l('Карт «Үнэлгээ баталгаажсан» болно.', 'The card reads «Үнэлгээ баталгаажсан».'),
      },
      {
        title: l('Финалын тайз', 'Stage final'),
        where: l('«Шүүлтийн үе» · финал', '«Шүүлтийн үе» · final'),
        labels: ['Шүүлтийн үе'],
        body: l('EXPO-ийн дараа чиглэл бүрээс 2 хүртэлх финалист 5 минут илтгэж, 3 минут асуултад хариулна. Финалын үеийг сонгож мөн адил үнэлнэ.', 'After EXPO up to two finalists per category pitch 5 minutes plus 3 minutes Q&A. Select the final round and score the same way.'),
        expect: l('Финалын үеийн төслүүд жагсана.', 'Final-round projects are listed.'),
      },
    ],
    pitfalls: [
      { title: l('Оноо дутуу', 'Missing scores'), body: l('«Бүх оноог оруулж, ашиг сонирхлын зөрчилгүйгээ батална уу.» гэвэл хоосон талбар болон тэмдэглэгээг шалгана.', 'If you see «Бүх оноог оруулж, ашиг сонирхлын зөрчилгүйгээ батална уу.», fill every field and tick the box.') },
      { title: l('Шүүлт хаалттай', 'Round closed'), body: l('«Шүүлт хаалттай» гэвэл зохион байгуулагч үеийг нээгээгүй эсвэл хаасан.', '«Шүүлт хаалттай» means organizers have not opened or have closed the round.') },
      { title: l('Зөрчилтэй баг', 'Conflicted team'), body: l('Өөрийн хүүхэд, сурагч, зөвлөсөн баг бол заавал татгалзана. Зөрчил бүртгэгдэж, үнэлгээг хасна.', 'Always recuse for your child, pupil or mentored team. The conflict is recorded and excluded.') },
      { title: l('Гурваас цөөн үнэлгээ', 'Fewer than three scores'), body: l('Төсөл бүрд дор хаяж 3 хүчинтэй бие даасан үнэлгээ шаардлагатай; дутвал дүн нийтлэгдэхгүй.', 'Each project needs at least three valid independent scores; results wait until then.') },
      { title: l('Оноо хуваалцах', 'Sharing scores'), body: l('Оноо, саналыг сурагч, эцэг эх, бусад шүүгчид дүн нийтлэхээс өмнө хэлэхгүй.', 'Never share scores or comments with students, parents or other judges before publication.') },
    ],
    example: {
      space: 'Шүүгч',
      heading: 'Миний үнэлгээ',
      status: { tone: 'info', text: 'booth-12 · Туршилт-07' },
      rows: [
        { label: l('Асуудал · 20%', 'Problem · 20%'), value: '8' },
        { label: l('Шийдэл · 25%', 'Solution · 25%'), value: '7' },
        { label: l('Шинэлэг байдал · 15%', 'Novelty · 15%'), value: '9' },
        { label: l('Хэрэгжилт · 25%', 'Execution · 25%'), value: '6' },
        { label: l('Танилцуулга · 15%', 'Presentation · 15%'), value: '8' },
      ],
      actions: ['Ноорог хадгалах', 'Үнэлгээ батлах'],
      note: l('Тооцоо: (8×20 + 7×25 + 9×15 + 6×25 + 8×15) ÷ 10 = 74 / 100', 'Weighted: (8×20 + 7×25 + 9×15 + 6×25 + 8×15) ÷ 10 = 74 / 100'),
    },
  },
  {
    slug: 'mcp',
    index: '07',
    group: 'staff',
    title: l('HTD MCP холболтыг ашиглах', 'Use the HTD MCP connection'),
    short: l('AI туслахаас эвентийн нийтийн мэдээллийг асуух, ажилтны нэгтгэсэн тоог хувийн токеноор авах.', 'Ask an AI assistant for public event facts; staff get aggregate counts with a personal token.'),
    audience: l(
      'Хөгжүүлэгч, зохион байгуулагч, AI туслахаар мэдээлэл шалгах хүн. Нийтийн хэрэгслийг хэн ч, ажилтны хэрэгслийг зөвхөн эрхтэй ажилтан ашиглана.',
      'Developers, organizers and anyone checking facts through an AI assistant. Public tools for everyone; staff tools for authorised staff only.',
    ),
    staff: true,
    start: '/api/mcp',
    prerequisites: [
      l('MCP клиент: MCP Inspector, Claude эсвэл ChatGPT (ажлын орчны эрхээс хамаарна).', 'An MCP client: MCP Inspector, Claude or ChatGPT (depends on workspace permissions).'),
      l('Сайтын нийтийн хаяг + /api/mcp (Streamable HTTP).', 'The site’s public address + /api/mcp (Streamable HTTP).'),
      l('Ажилтны хэрэгсэлд: зөвшөөрсөн, хоёр алхамт баталгаажуулалттай данс ба зохион байгуулагчийн үүсгэсэн хувийн токен.', 'For staff tools: an approved two-step-protected account and a personal token created by an organizer.'),
    ],
    steps: [
      {
        title: l('Endpoint-ийг тодорхойлох', 'Know the endpoint'),
        where: l('/api/mcp', '/api/mcp'),
        labels: [],
        code: ['https://<сайтын-хаяг>/api/mcp'],
        body: l('HTD MCP нь сайтын /api/mcp зам дээр Streamable HTTP-ээр ажиллана. Зөвхөн уншдаг: өөрчлөх, устгах, SQL ажиллуулах хэрэгсэл байхгүй.', 'HTD MCP runs over Streamable HTTP at /api/mcp. Read-only: no tools to change, delete or run SQL.'),
        expect: l('Хаягийг хуулж бэлдсэн.', 'You have the address ready.'),
      },
      {
        title: l('MCP Inspector-оор шалгах', 'Test with MCP Inspector'),
        where: l('Өөрийн компьютерийн терминал', 'Your computer’s terminal'),
        labels: [],
        code: ['npx @modelcontextprotocol/inspector'],
        body: l('Inspector нээгдэхэд Transport: Streamable HTTP, URL: https://<сайтын-хаяг>/api/mcp гэж оруулаад Connect → Tools → List Tools.', 'In Inspector set Transport to Streamable HTTP and the URL to https://<site>/api/mcp, then Connect → Tools → List Tools.'),
        expect: l('get_event_info, get_registration_guide, get_schedule, get_rules, get_capacity_summary жагсана.', 'get_event_info, get_registration_guide, get_schedule, get_rules and get_capacity_summary are listed.'),
      },
      {
        title: l('Нийтийн хэрэгсэл ажиллуулах', 'Run the public tools'),
        where: l('Inspector · Tools', 'Inspector · Tools'),
        labels: [],
        code: ['get_event_info', 'get_registration_guide', 'get_schedule', 'get_rules', 'get_capacity_summary'],
        body: l('get_event_info — нийтийн баримт, бүртгэлийн төлөв (төлөвлөсөн ба батлагдсаныг ялгана); get_registration_guide — builder эсвэл менторын заавар; get_schedule — нийтэлсэн хөтөлбөр; get_rules — баталсан дүрэм, хувилбар; get_capacity_summary — зөвхөн нэгтгэсэн тоо.', 'get_event_info — public facts and registration status (proposed vs confirmed); get_registration_guide — builder or mentor guide; get_schedule — published programme; get_rules — approved rules and versions; get_capacity_summary — aggregate counts only.'),
        expect: l('Хариунд хүний нэр, сургуулийн жагсаалт, холбоо барих мэдээлэл огт байхгүй. Бүртгэл хаалттай гэж харагдана.', 'No names, school rosters or contact details ever appear. Registration shows as closed.'),
      },
      {
        title: l('Claude-д холбох', 'Connect Claude'),
        where: l('Claude-ийн connector тохиргоо', 'Claude connector settings'),
        labels: [],
        code: ['claude mcp add --transport http htd https://<сайтын-хаяг>/api/mcp'],
        body: l('Claude Code-д дээрх тушаалыг ажиллуулна. Claude апп дээр custom connector нэмж мөн URL-ыг оруулна. OAuth бэлэн болтол нийтийн хэрэгсэл л ажиллана.', 'In Claude Code run the command above. In the Claude app add a custom connector with the same URL. Until OAuth ships only public tools work.'),
        expect: l('“Бүртгэл нээлттэй юу?” гэж асуухад get_event_info дуудагдаж, хаалттай гэж хариулна.', 'Asking “Is registration open?” calls get_event_info and answers that it is closed.'),
      },
      {
        title: l('ChatGPT-д холбох', 'Connect ChatGPT'),
        where: l('ChatGPT · custom connector / developer mode', 'ChatGPT · custom connector / developer mode'),
        labels: [],
        code: ['https://<сайтын-хаяг>/api/mcp'],
        body: l('Ажлын орчны эрх зөвшөөрвөл custom connector нэмж URL-ыг оруулна. OAuth хэрэгжих хүртэл ChatGPT-д ажилтны хэрэгсэл ажиллахгүй — зөвхөн нийтийн хэрэгсэл.', 'If your workspace allows it, add a custom connector with the URL. Until OAuth ships, staff tools do not work in ChatGPT — public tools only.'),
        expect: l('Нийтийн таван хэрэгсэл харагдана.', 'The five public tools are visible.'),
      },
      {
        title: l('Ажилтны хэрэгсэл (хувийн токен)', 'Staff tools (personal token)'),
        where: l('MCP клиентийн header тохиргоо', 'MCP client header settings'),
        labels: [],
        code: ['Authorization: Bearer <таны-хувийн-токен>', 'get_operations_summary', 'get_team_coverage_summary'],
        body: l('Зохион байгуулагч хоёр алхамт баталгаажуулалттай дансаараа танд хувийн, хугацаатай, зөвхөн уншдаг токен үүсгэнэ. Клиентдээ Authorization толгой нэмнэ. Эдгээр хэрэгсэл зөвхөн нэгтгэсэн тоо буцаана: ажил, ирц, илгээлт, ментор, шүүлтийн хамрах хүрээ.', 'An organizer with two-step verification creates a personal, expiring, read-only token for you. Add the Authorization header in your client. These tools return aggregate counts only: tasks, check-in, submissions, mentor and judging coverage.'),
        expect: l('Токенгүй үед ажилтны хэрэгсэл эрхгүй гэсэн алдаа буцаана.', 'Without a token staff tools return an authorisation error.'),
      },
      {
        title: l('Токеноо хамгаалах', 'Protect your token'),
        where: l('Хаа сайгүй', 'Everywhere'),
        labels: [],
        body: l('Токенийг чат, дэлгэцийн бичлэг, код, баримт бичигт бүү оруул. Алдсан эсвэл сэжиглэвэл зохион байгуулагчид мэдэгдэж цуцлуулна.', 'Never put the token in chats, recordings, code or documents. If lost or suspected, ask an organizer to revoke it.'),
        expect: l('Бичлэгт зөвхөн <таны-хувийн-токен> гэсэн орлуулга харагдана.', 'Recordings only ever show the <таны-хувийн-токен> placeholder.'),
      },
    ],
    pitfalls: [
      { title: l('401 / эрхгүй', '401 / unauthorised'), body: l('Ажилтны хэрэгслийг токенгүй, хугацаа дууссан эсвэл цуцлагдсан токеноор дуудвал татгалзана.', 'Staff tools refuse calls without a token, or with an expired or revoked one.') },
      { title: l('ChatGPT-д ажилтны хэрэгсэл алга', 'No staff tools in ChatGPT'), body: l('OAuth хэрэгжих хүртэл энэ хэвийн. Нийтийн хэрэгслийг ашиглана.', 'Expected until OAuth ships. Use the public tools.') },
      { title: l('Хувийн мэдээлэл хүсэх', 'Asking for personal data'), body: l('MCP хэрэгсэл хүний нэр, хүлээлгийн жагсаалтын нэр, сургуулийн нарийн жагсаалт, оноо буцаахгүй.', 'No tool returns names, waitlist names, exact school rosters or scores.') },
      { title: l('Зохиомол тоог бодит гэж ойлгох', 'Treating demo numbers as real'), body: l('Демо орчны тоо бодит статистик биш. Бодит төлөвийг зөвхөн нийтийн сайтаас шалгана.', 'Demo numbers are not real statistics. Check real state on the public site only.') },
      { title: l('Токен бичлэгт орсон', 'Token visible in a recording'), body: l('Бичлэгийг нийтлэхгүй, токенийг даруй цуцлуулна.', 'Do not publish the recording; have the token revoked at once.') },
    ],
    example: {
      space: 'MCP',
      heading: 'get_capacity_summary',
      status: { tone: 'neutral', text: 'Зөвхөн уншина · нэгтгэсэн тоо' },
      rows: [],
      code: `→ tools/call  get_capacity_summary
← {
    "registration": "closed",
    "builderSeats": 150,
    "mentorSlots": 20,
    "teamLimit": 40,
    "maxPerSchool": 8,
    "example": true
  }`,
      note: l('Хариуны хэлбэрийн жишээ. Бодит бүтэц өөр байж болно; хүний мэдээлэл хэзээ ч орохгүй.', 'Illustrative response shape. The real structure may differ; personal data is never included.'),
    },
  },
];

export const TUTORIAL_SLUGS = TUTORIALS.map((t) => t.slug);

export function tutorialBySlug(slug: string): Tutorial | undefined {
  return TUTORIALS.find((t) => t.slug === slug);
}

/** Clamp a `?step=` query value to a valid 1-based index, or null for the full list. */
export function parseStep(raw: string | null | undefined, total: number): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(Math.max(n, 1), total);
}
