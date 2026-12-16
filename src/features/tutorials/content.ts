// Role tutorials for HACK THE DARKHAN 2027. Plain data module (no 'use client'): imported by the
// server pages for metadata/static params and by the client view. Public guidance only — no secrets,
// no internal hosts, no real people. Every label in `labels` is quoted from the real V2 screens
// (src/features/event/*.tsx: portal, builder-application, workspace-selector, teams, hardware,
// checkin-desk, judge-desk, judging-admin, tasks, sponsor-logos, mcp-oauth, mcp-tokens, invite) and the
// official rules digest (docs/official-rules-2027.md). Re-check the screen before changing a label.
import { l, type L } from '@/lib/i18n/core';

export type TutorialSlug = 'builder' | 'team' | 'submit' | 'mentor' | 'checkin' | 'judge' | 'organizer' | 'admin' | 'sponsor' | 'mcp';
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

/** Fixed event facts. The organizers selected the date and approved the venue. Awards are planned. */
export const FACTS: { label: L; value: L; note?: L }[] = [
  { label: l('Огноо', 'Date'), value: l('2027.03.13', '13 Mar 2027'), note: l('Цагийн хуваарийг «Хөтөлбөр» хэсгээс шалгана уу.', 'Check the Programme page for the official timings.') },
  { label: l('Байр', 'Venue'), value: l('Дархан-Уул, ЕБС-ийн 31 дүгээр сургууль', 'School No. 31, Darkhan-Uul'), note: l('Байршил батлагдсан', 'Venue approved') },
  { label: l('Суудал', 'Seats'), value: l('Сурагчдад 100 суудал', '100 places for school students'), note: l('Ментор, шүүгч, ажилтны тоог тусад нь тооцно.', 'Mentors, judges and staff are counted separately.') },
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
    short: l('Сурагч хаяг үүсгэж, долоон алхамт хүсэлт илгээн, эрх батлагдсаны дараа QR тасалбар авч бэлтгэлээ хангах.', 'A student creates an account, sends the seven-step request, gets a QR ticket once admitted and prepares for the day.'),
    audience: l(
      'Арга хэмжээний өдөр 18 нас хүрээгүй, Дархан-Уулын ерөнхий боловсролын сургуулийн сурагч. Их, дээд сургууль, коллежийн оюутан оролцохгүй.',
      'Darkhan-Uul general-education students under 18 on the event day. University and college students cannot take part.',
    ),
    staff: false,
    start: '/event?apply=builder',
    prerequisites: [
      l('Өөрийн имэйл хаяг — баталгаажуулах холбоос ирнэ.', 'Your own email address — a verification link is sent to it.'),
      l('Хууль ёсны төлөөлөгч (эцэг, эх эсвэл асран хамгаалагч)-ийн бичгээр өгсөн зөвшөөрөл. Сургуулийн хариуцсан багшаар дамжуулан шалгуулна.', 'Written consent from your legal guardian, checked by organizers through your school’s responsible teacher.'),
      l('Сургуулийн нэр, гол ур чадвар, 10–300 тэмдэгтийн товч танилцуулга, подволкны хэмжээ.', 'Your school, main skill, a 10–300 character introduction and T-shirt size.'),
      l('Бүртгэл нээгдсэн байх. Одоогоор хаалттай.', 'Registration must be open. It is closed now.'),
    ],
    steps: [
      {
        title: l('Бүртгэлийн хуудас нээж Builder-ийг сонгох', 'Open registration and choose Builder'),
        where: l('/event · «Бүртгэл»', '/event · «Бүртгэл»'),
        labels: ['Бүртгэл', 'Builder · Оролцогч'],
        body: l('Нүүр хуудаснаас «Бүртгэл» руу орж «Builder · Оролцогч»-ийг сонгоно.', 'From the home page open «Бүртгэл» and choose «Builder · Оролцогч».'),
        expect: l('«Builder · Оролцогч» тодорч, «Нэвтрэх», «Бүртгэл үүсгэх» товч харагдана.', '«Builder · Оролцогч» is highlighted with «Нэвтрэх» and «Бүртгэл үүсгэх».'),
      },
      {
        title: l('Хаяг үүсгэж, ажлын хэсгээ сонгох', 'Create an account and pick your workspace'),
        where: l('/register → имэйл → /login → /event', '/register → email → /login → /event'),
        labels: ['Бүртгэл үүсгэх', 'Нэвтрэх', 'Ажлын хэсгээ сонгоно уу', 'Оролцогч'],
        body: l('Анх удаа бол «Бүртгэл үүсгэх»-ийг дарж, имэйлд ирсэн холбоосоор хаягаа баталгаажуулна. «Нэвтрэх»-ээр орсны дараа «Ажлын хэсгээ сонгоно уу» жагсаалтаас «Оролцогч»-ийг сонгоно. Нэг л эрхтэй бол шууд нээгдэнэ.', 'First time? Press «Бүртгэл үүсгэх» and confirm the link in your email. After «Нэвтрэх», pick «Оролцогч» in «Ажлын хэсгээ сонгоно уу». With a single role it opens directly.'),
        expect: l('«1/7 · Үндсэн мэдээлэл» гарчигтай маягт нээгдэнэ. Бүртгэл хаалттай үед оронд нь «Бүртгэл одоогоор хаалттай.» гэж гарна.', 'A form titled «1/7 · Үндсэн мэдээлэл» opens. While closed you see «Бүртгэл одоогоор хаалттай.» instead.'),
      },
      {
        title: l('1/7 · Үндсэн мэдээлэл', '1/7 · Basic details'),
        where: l('Маягтын 1-р алхам', 'Form step 1'),
        labels: ['Үндсэн мэдээлэл', 'Нэр', 'Сургууль', 'Батлагдсан жагсаалтаас сонгоно уу', 'Нас (арга хэмжээний өдөр)', '18 хүрээгүй', 'Дараах'],
        body: l('Нэрээ бичиж, сургуулиа батлагдсан жагсаалтаас сонгоно. «Нас (арга хэмжээний өдөр)» хэсэгт «18 хүрээгүй»-г сонгоно.', 'Enter your name and pick your school from the approved list. Under «Нас (арга хэмжээний өдөр)» pick «18 хүрээгүй».'),
        expect: l('«Дараах» дарахад «2/7 · Ур чадвар» нээгдэнэ. Дээд талын алхмын жагсаалтаас аль алхамд байгаагаа харна.', '«Дараах» opens «2/7 · Ур чадвар». The step list at the top shows where you are.'),
      },
      {
        title: l('2/7 · Ур чадвар', '2/7 · Skill'),
        where: l('Маягтын 2-р алхам', 'Form step 2'),
        labels: ['Ур чадвар', 'Миний үндсэн ур чадвар', 'Код', 'Дизайн', 'Электроник', 'Судалгаа', 'Илтгэл', 'AI'],
        body: l('Хамгийн сайн хийдэг нэг ур чадвараа сонгоно. Багийн бусад гишүүд өөр ур чадвартай байж болно — баг санал болгоход үүнийг ашиглана.', 'Pick the one skill you are best at. Teammates may have other skills — it is used for team suggestions.'),
        expect: l('Сонгоогүй бол «Үндсэн ур чадвараа сонгоно уу.» гэж гарна.', 'Without a choice you see «Үндсэн ур чадвараа сонгоно уу.»'),
      },
      {
        title: l('3/7 · Миний танилцуулга', '3/7 · Introduction'),
        where: l('Маягтын 3-р алхам', 'Form step 3'),
        labels: ['Миний танилцуулга', 'Өөрийн товч танилцуулга'],
        body: l('Юу бүтээх сонирхолтойгоо 10–300 тэмдэгтээр бичнэ. Утас, имэйл бичихгүй — танилцуулгыг зөвхөн зохион байгуулагч хянана.', 'Write 10–300 characters about what you want to build. No phone or email — only organizers read it.'),
        expect: l('Тэмдэгтийн тоо доор харагдана. Буруу бол «Танилцуулгаа 10–300 тэмдэгтээр бичнэ үү.»', 'A character counter shows below. If invalid you see «Танилцуулгаа 10–300 тэмдэгтээр бичнэ үү.»'),
      },
      {
        title: l('4/7 · Багийн сонголт', '4/7 · Team choice'),
        where: l('Маягтын 4-р алхам', 'Form step 4'),
        labels: ['Багийн сонголт', 'Багаа хэрхэн бүрдүүлэх вэ?', 'Багтай', 'Ганцаараа', 'Баг хайж байна'],
        body: l('Багтай ирэх, ганцаараа оролцох эсвэл баг хайж байгаагаа сонгоно. Бүртгэлийн үед төслийн чиглэл сонгохгүй — чиглэлийг төсөл илгээхдээ сонгоно. Баг өөрөө эрх батлагдсаны дараа «Баг» хэсэгт үүснэ.', 'Choose whether you come with a team, alone, or are looking for one. No project category is chosen during registration — you pick it when submitting. The team itself is created later in «Баг».'),
        expect: l('«Дараах» дарахад «5/7 · Подволкны хэмжээ» нээгдэнэ.', '«Дараах» opens «5/7 · Подволкны хэмжээ».'),
      },
      {
        title: l('5/7 · Подволкны хэмжээ', '5/7 · T-shirt size'),
        where: l('Маягтын 5-р алхам', 'Form step 5'),
        labels: ['Подволкны хэмжээ', 'Шаардлагагүй', 'Discord нэр (заавал биш)'],
        body: l('XS–XXL-ээс хэмжээгээ эсвэл «Шаардлагагүй»-г сонгоно. Discord нэр заавал биш бөгөөд бусдад харагдахгүй.', 'Pick a size from XS–XXL or «Шаардлагагүй». The Discord name is optional and never shown to others.'),
        expect: l('Сонгоогүй бол «Хэмжээ эсвэл “Шаардлагагүй” гэдгийг сонгоно уу.»', 'Without a choice: «Хэмжээ эсвэл “Шаардлагагүй” гэдгийг сонгоно уу.»'),
      },
      {
        title: l('6/7 · Дүрэм, зөвшөөрөл', '6/7 · Rules and consent'),
        where: l('Маягтын 6-р алхам', 'Form step 6'),
        labels: ['Дүрэм, зөвшөөрөл', 'Дүрэм, нууцлалын нөхцөлтэй танилцаж зөвшөөрлөө.', 'Асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл шаардлагатайг ойлгосон.'],
        body: l('Дүрэм, нууцлалын нөхцөлийг уншаад хоёр тэмдэглэгээг хийнэ. Асран хамгаалагчийн зөвшөөрөл баталгаажаагүй бол суудал, тасалбар олгогдохгүй.', 'Read the rules and privacy terms and tick both boxes. Without verified guardian consent no seat or ticket is issued.'),
        expect: l('«Дараах» дарахад «7/7 · Нягтлах» нээгдэнэ.', '«Дараах» opens «7/7 · Нягтлах».'),
      },
      {
        title: l('7/7 · Нягтлаад хүсэлт илгээх', '7/7 · Review and send'),
        where: l('Маягтын 7-р алхам', 'Form step 7'),
        labels: ['Нягтлах', 'Засах', 'Хадгалаад нягтлах', 'Хүсэлт илгээх'],
        body: l('Мөр бүрийг шалгана. Засах бол тухайн мөрийн «Засах»-ыг дараад «Хадгалаад нягтлах»-аар буцна. Дараа нь «Хүсэлт илгээх»-ийг дарна.', 'Check each row. To fix one press its «Засах», then «Хадгалаад нягтлах». Finally press «Хүсэлт илгээх».'),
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
        labels: ['Нэвтрэх тасалбар', 'QR код авах', 'Ирц бүртгэгдсэн', 'Гарсан нь бүртгэгдсэн'],
        body: l('«Нэвтрэх тасалбар» доорх «QR код авах»-ыг дарна. Арга хэмжээний өдөр нийтлэгдсэн ирцийн цагт ажилтанд үзүүлнэ. Тасалбараа бусдад бүү дамжуул.', 'Press «QR код авах» under «Нэвтрэх тасалбар». Show it to check-in staff during the published check-in window. Never pass it on.'),
        expect: l('QR зураг ба HTD-XXXX-XXXX-XXXX хэлбэрийн код гарна. Ирц авсны дараа «Ирц бүртгэгдсэн», гарахад «Гарсан нь бүртгэгдсэн».', 'A QR image and an HTD-XXXX-XXXX-XXXX code appear. After check-in it reads «Ирц бүртгэгдсэн»; after leaving, «Гарсан нь бүртгэгдсэн».'),
      },
      {
        title: l('Дүрэм уншиж, бэлтгэлээ шалгах', 'Read the rules and check your preparation'),
        where: l('«Дүрэм» · «Юу авчрах вэ?»', '«Дүрэм» · «Юу авчрах вэ?»'),
        labels: ['Дүрэм', 'Албан ёсны дүрмийн товч', 'Юу авчрах вэ?', 'Бэлтгэлийн шалгах хуудас', 'Авчрах зүйлс'],
        body: l('«Дүрэм»-д оролцох эрх, баг, чиглэл, төсөл илгээх журам, EXPO, шүүлт, шагнал, ёс зүй ба аюулгүй байдлын товч бий. «Юу авчрах вэ?»-д 8 зүйлтэй шалгах хуудас, авчрах зүйлс бий. Албан ёсны цагийг «Хөтөлбөр»-өөс шалгана уу.', '«Дүрэм» summarises eligibility, teams, categories, the submission process, EXPO, judging, awards, conduct and safety. «Юу авчрах вэ?» has the 8-point checklist, and what to bring. Check the Programme page for the official timings.'),
        expect: l('Хоёр хэсэг хоёулаа «төсөл» гэсэн тэмдэглэгээтэй — зохион байгуулагч батлах хүртэл өөрчлөгдөж болно.', 'Both are marked as drafts — they may change until the organizers approve them.'),
      },
    ],
    pitfalls: [
      { title: l('Насанд хүрсэн хүн Builder болохгүй', 'Adults cannot register as builders'), body: l('«18 ба түүнээс дээш» сонговол маягт үргэлжлэхгүй: «Builder-ээр зөвхөн 18 нас хүрээгүй ерөнхий боловсролын сургуулийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.»', 'Choosing «18 ба түүнээс дээш» stops the form; adults apply as mentors.') },
      { title: l('Сургуулийн 9 дэх сурагч', 'The 9th student from one school'), body: l('Нэг сургуулиас 8 хүртэл сурагч батлагдана. 9 дэх нь «Хүлээлгийн жагсаалтад орлоо» гэж харагдана.', 'At most 8 students per school are admitted. The 9th sees «Хүлээлгийн жагсаалтад орлоо».') },
      { title: l('100 суудал дүүрсэн', 'All 100 seats are taken'), body: l('Шинэ хүсэлт хүлээлгийн жагсаалтад орно. Дахин бүү илгээ — дарааллын дугаар хадгалагдана.', 'New requests go to the waitlist. Do not resend — your queue number is kept.') },
      { title: l('Сургууль жагсаалтад алга', 'School not on the list'), body: l('Зөвхөн батлагдсан жагсаалтад буй сургуулийн сурагч оролцоно. Сургууль тань байхгүй бол хариуцсан багшаараа зохион байгуулагчаас лавлана.', 'Only students of schools on the approved list take part. If yours is missing, ask organizers through your responsible teacher.') },
      { title: l('Зөвшөөрөл шалгагдаагүй', 'Consent not yet verified'), body: l('Зөвшөөрөл шалгагдах хүртэл суудал түгжигдэхгүй, төлөв «Хүсэлтийг хүлээн авлаа» хэвээр. Зөвшөөрөлгүй бол өдөр нь нэвтрүүлэхгүй.', 'Until consent is verified no seat is held. Without consent you are not admitted on the day.') },
      { title: l('Холбоо барих мэдээлэл бичсэн', 'Contact details in text'), body: l('Нэр, танилцуулгад утас, имэйл бичвэл маягт зөвшөөрөхгүй.', 'The form refuses phone numbers or emails in your name or introduction.') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Бүртгэл',
      status: { tone: 'pending', text: '№ 12 · Хүсэлтийг хүлээн авлаа' },
      rows: [
        { label: l('Нэр', 'Name'), value: 'Туршилт Сурагч' },
        { label: l('Сургууль', 'School'), value: 'Жишээ сургууль' },
        { label: l('Нас', 'Age'), value: '18 хүрээгүй' },
        { label: l('Ур чадвар', 'Skill'), value: 'Электроник' },
        { label: l('Багийн сонголт', 'Team plan'), value: 'Баг хайж байна' },
        { label: l('Подволкны хэмжээ', 'T-shirt size'), value: 'M' },
      ],
      note: l('Шалгалтын дараа оролцох эрх баталгаажна.', 'Admission follows review.'),
    },
  },
  {
    slug: 'team',
    index: '02',
    group: 'people',
    title: l('Баг бүрдүүлэх, тоног төхөөрөмж захиалах', 'Form a team and book equipment'),
    short: l('Баг хайж олох, санал болгосон багт зөвшөөрөх, урилга, багийн хяналттай суваг, ментор, Arduino ба 3D хэвлэлтийн захиалга.', 'Find a team, consent to a suggested team, invitations, the supervised team channel, your mentor, Arduino and 3D printer bookings.'),
    audience: l('Оролцох эрх нь батлагдсан Builder.', 'Admitted builders.'),
    staff: false,
    start: '/event?role=app&tab=team',
    prerequisites: [
      l('Төлөв «Оролцох эрх баталгаажсан» байх.', 'Your state reads «Оролцох эрх баталгаажсан».'),
      l('Багийн бүх гишүүн эрх нь батлагдсан сурагч байх. Баг 1–4 хүнтэй, нийт 40 хүртэл баг.', 'Every member is an admitted student. Teams have 1–4 members; at most 40 teams.'),
      l('Холбоо барих мэдээлэлгүй, богино багийн нэр.', 'A short team name without contact details.'),
    ],
    steps: [
      {
        title: l('«Баг» хэсгийг нээх', 'Open «Баг»'),
        where: l('«Оролцогч» · «Баг»', '«Оролцогч» · «Баг»'),
        labels: ['Багийн хэсэг', 'Баг', 'Надад тохирох баг олох'],
        body: l('«Бүртгэл» хэсгийн «Багийн хэсэг» эсвэл зүүн цэсний «Баг»-ийг дарна.', 'Press «Багийн хэсэг» on «Бүртгэл» or «Баг» in the side menu.'),
        expect: l('«Надад тохирох баг олох» хэсэгт «Баг · n/40 · Багт 1–4 хүн» гэж харагдана. Та өөрөө баталгаажуулсны дараа л багт нэгдэнэ.', '«Надад тохирох баг олох» shows «Баг · n/40 · Багт 1–4 хүн». You join a team only after confirming it yourself.'),
      },
      {
        title: l('Баг хайж буйгаа харуулах', 'Show that you are looking for a team'),
        where: l('«Надад тохирох баг олох»', '«Надад тохирох баг олох»'),
        labels: ['Намайг баг хайж буй сурагчдын жагсаалтад харуулах'],
        body: l('Тэмдэглэвэл ахлагч, зохион байгуулагчид зөвхөн таны дугаар (№) ба ур чадварыг харна. Нэр, сургууль, холбоо барих мэдээлэл харагдахгүй. Хүссэн үедээ нууна.', 'When ticked, captains and organizers see only your number and skill — never your name, school or contacts. Untick any time.'),
        expect: l('«Таныг баг хайж буй жагсаалтад харууллаа.»', '«Таныг баг хайж буй жагсаалтад харууллаа.»'),
      },
      {
        title: l('Санал болгосон багт зөвшөөрөх', 'Consent to a suggested team'),
        where: l('«Зохион байгуулагчийн санал болгосон баг»', '«Зохион байгуулагчийн санал болгосон баг»'),
        labels: ['Зохион байгуулагчийн санал болгосон баг', 'Багт орохыг зөвшөөрөх', 'Татгалзах'],
        body: l('Зохион байгуулагч ур чадвар нөхсөн баг санал болгож болно. Гишүүн бүрийн дугаар, ур чадвар, хариуг харна. Бүх гишүүн зөвшөөрсний дараа л баг бүрдэнэ; нэг хүн татгалзвал санал цуцлагдана.', 'Organizers may suggest a team with complementary skills. You see each member’s number, skill and answer. The team forms only when every member agrees; one refusal cancels it.'),
        expect: l('Төлөв «Хариу хүлээж байна» → «Баг бүрдсэн» эсвэл «Цуцлагдсан».', 'State «Хариу хүлээж байна» → «Баг бүрдсэн» or «Цуцлагдсан».'),
      },
      {
        title: l('Тохирох баг хайж хүсэлт илгээх', 'Find a matching team and request to join'),
        where: l('«Санал болгосон» · «Бүх баг»', '«Санал болгосон» · «Бүх баг»'),
        labels: ['Санал болгосон', 'Бүх баг', 'Баг хайх', 'Нэгдэх хүсэлт', 'Хүсэлт цуцлах'],
        body: l('«Санал болгосон» хэсэгт баг бүр яагаад танд тохирохыг харна. «Бүх баг»-ийг сонговол бусад нээлттэй баг харагдана. Нэр, ур чадвар эсвэл чиглэлээр хайна. Сул байртай багт «Нэгдэх хүсэлт»-ийг дарна.', '«Санал болгосон» explains each match. Choose «Бүх баг» to see all open teams. Search by name, skill or category. Press «Нэгдэх хүсэлт» on a team with a free place.'),
        expect: l('Ахлагч зөвшөөрвөл танд урилга ирнэ; урилгыг та өөрөө баталгаажуулна. Байхгүй бол «Сул байртай нээлттэй баг алга.»', 'If the captain accepts you get an invitation to confirm yourself. With none: «Сул байртай нээлттэй баг алга.»'),
      },
      {
        title: l('Урилга хүлээн авах', 'Accept an invitation'),
        where: l('«Баг» хэсгийн дээд хэсэг', 'Top of «Баг»'),
        labels: ['Урилга', 'Нэгдэх', 'Татгалзах'],
        body: l('Ирсэн урилга «Багийн нэр · Урилга» хэлбэрээр харагдана. «Нэгдэх» эсвэл «Татгалзах»-ыг сонгоно. Нэг сурагч нэг л багт байна.', 'Invitations show as «team name · Урилга». Choose «Нэгдэх» or «Татгалзах». A student belongs to one team only.'),
        expect: l('Нэгдсэний дараа багийн нэр, гишүүдийн дугаар харагдана.', 'After joining you see the team name and member numbers.'),
      },
      {
        title: l('Шинэ баг үүсгэх (ахлагч)', 'Create a new team (captain)'),
        where: l('«Шинэ баг үүсгэх · 1–4 хүн»', '«Шинэ баг үүсгэх · 1–4 хүн»'),
        labels: ['Шинэ баг үүсгэх · 1–4 хүн', 'Багийн нэр', 'Хайж буй ур чадвар', 'Багаа хайлтад харуулж, хүсэлт авах', 'Баг үүсгэх'],
        body: l('Хэсгийг нээж багийн нэрээ бичнэ. Гишүүн хайж байгаа бол ур чадвар сонгоод хайлтад харуулна. Үүсгэсэн хүн ахлагч болно.', 'Open it and enter a team name. Looking for members? Pick a skill and make the team visible. The creator becomes captain.'),
        expect: l('Багийн нэр гарчиг болж, «Гишүүд · № 12» гэж харагдана.', 'The team name becomes the heading with «Гишүүд · № 12».'),
      },
      {
        title: l('Гишүүн урих, хүсэлтэд хариулах (ахлагч)', 'Invite members and answer requests (captain)'),
        where: l('Өөрийн багийн хуудас', 'Your team page'),
        labels: ['Багийн хайлтын тохиргоо', 'Төлөвлөж буй чиглэл', 'Тохиргоо хадгалах', 'Баг хайж буй сурагчид', 'Урилга илгээх', 'Урилга буцаах', 'Урих'],
        body: l('«Багийн хайлтын тохиргоо»-нд хайж буй ур чадвар, төлөвлөж буй чиглэлээ хадгална. «Баг хайж буй сурагчид»-аас «Урилга илгээх»-ийг дарна — сурагч өөрөө баталгаажуулна. Ирсэн нэгдэх хүсэлтэд «Урих» эсвэл «Татгалзах».', 'Save wanted skills and the planned category in «Багийн хайлтын тохиргоо». Press «Урилга илгээх» in «Баг хайж буй сурагчид» — the student confirms it. Answer join requests with «Урих» or «Татгалзах».'),
        expect: l('«Урилга илгээлээ. Сурагч өөрөө баталгаажуулна.» Илгээсэн урилга «Илгээсэн урилга» хэсэгт.', '«Урилга илгээлээ. Сурагч өөрөө баталгаажуулна.» Sent invitations appear under «Илгээсэн урилга».'),
      },
      {
        title: l('Багийн хяналттай суваг', 'The supervised team channel'),
        where: l('«Баг» · «Багийн суваг»', '«Баг» · «Багийн суваг»'),
        labels: ['Багийн суваг', 'Багийн суваг нээх', 'Зурвас', 'Илгээх', 'Мэдээлэх'],
        body: l('Сувгийг гишүүд, томилогдсон ментор, зохион байгуулагчид харна. Хувийн (1:1) чат байхгүй. Утас, хаяг, нууц үг бичихгүй. Зохисгүй зурвасыг «Мэдээлэх»-ээр илгээнэ.', 'Members, the assigned mentor and organizers see the channel. There is no private (1:1) chat. Never post phones, addresses or passwords. Report inappropriate messages with «Мэдээлэх».'),
        expect: l('Утас, имэйл бичвэл «Утас, имэйл зэрэг хувийн мэдээлэл бүү бичээрэй.» гэж гарч илгээхгүй.', 'Phones or emails are blocked with «Утас, имэйл зэрэг хувийн мэдээлэл бүү бичээрэй.»'),
      },
      {
        title: l('Ментороо харах', 'See your mentor'),
        where: l('Өөрийн багийн хуудас', 'Your team page'),
        labels: ['Ментор'],
        body: l('Зохион байгуулагч менторыг багийн чиглэл, ур чадвар, хэрэгцээгээр автоматаар хуваарилж, шалгаж батална. Нэг ментор 2 хүртэлх багт тусална, зөвхөн багийн сувгаар харилцана.', 'Organizers assign mentors automatically by category, skills and needs, then review the plan. A mentor supports up to two teams and talks only in the team channel.'),
        expect: l('«Ментор · Жишээ Ментор» маягаар харагдана.', 'Shown as e.g. «Ментор · Жишээ Ментор».'),
      },
      {
        title: l('Arduino, 3D хэвлэлтийн цаг захиалах', 'Book Arduino kits and 3D printer slots'),
        where: l('«Оролцогч» · «Тоног төхөөрөмж»', '«Оролцогч» · «Тоног төхөөрөмж»'),
        labels: ['Тоног төхөөрөмж', 'Arduino ба иж бүрдэл', 'Багтаа захиалах', '3D хэвлэлтийн цаг', 'Цаг захиалах', 'Манай захиалгууд', 'Цуцлах'],
        body: l('Үлдэгдэл бодит цагаар шинэчлэгдэнэ; баг бүрд хязгаартай. Захиалсныг зохион байгуулагчаас биечлэн авна. 3D принтерийг зөвхөн ажилтны хяналттай ашиглана; цаг эхлэхээс өмнө цуцалж болно.', 'Stock updates live and each team has a limit. Collect reserved items from organizers in person. The 3D printer is used only under staff supervision; cancel before the slot starts if needed.'),
        expect: l('«Захиаллаа. Зохион байгуулагчаас авна уу.», «Хэвлэлтийн цаг захиаллаа.» Төлөв «Манай захиалгууд»-д харагдана.', '«Захиаллаа. Зохион байгуулагчаас авна уу.» and «Хэвлэлтийн цаг захиаллаа.»; states show under «Манай захиалгууд».'),
      },
      {
        title: l('Материал, багажаа урьдчилан мэдүүлэх', 'Declare materials and tools in advance'),
        where: l('«Тоног төхөөрөмж» · «Материал, багаж урьдчилан мэдүүлэх»', '«Тоног төхөөрөмж» · materials'),
        labels: ['Материал, багаж урьдчилан мэдүүлэх', 'Авчрах багаж', 'Гагнуур, халаалт, зүсэлт эсвэл өндөр чадлын багаж хэрэгтэй', 'Жагсаалт хадгалах'],
        body: l('Инженерчлэлийн багууд эд анги, материал, багажаа урьдчилан бичнэ. Гагнуур, халаалт, зүсэлт, өндөр чадлын багажийг зөвхөн зөвшөөрсөн хэсэгт насанд хүрсэн мэргэжилтний хяналтад ашиглана.', 'Engineering teams list parts, materials and tools in advance. Soldering, heating, cutting and high-power tools are used only in the approved area under adult supervision.'),
        expect: l('«Жагсаалтыг хадгаллаа. Зохион байгуулагч хянана.» → «Зохион байгуулагч хянасан».', '«Жагсаалтыг хадгаллаа. Зохион байгуулагч хянана.» → «Зохион байгуулагч хянасан».'),
      },
    ],
    pitfalls: [
      { title: l('Баг 4 хүнтэй болсон', 'Team is full at 4'), body: l('Багт 4-өөс олон сурагч орохгүй. Дүүрсэн баг шинэ хүсэлт авахгүй.', 'No team has more than four students; full teams take no new requests.') },
      { title: l('40 багийн хязгаар', 'The 40-team limit'), body: l('40 баг бүрдсэний дараа шинэ баг үүсэхгүй — сул байртай багт нэгдэх хүсэлт илгээнэ.', 'Once 40 teams exist no new team can be created — request to join a team with a free place.') },
      { title: l('Зөвшөөрөлгүйгээр багт оруулахгүй', 'Nobody is added without consent'), body: l('Урилга, санал болгосон баг аль алинд нь гишүүн бүр өөрөө баталгаажуулна.', 'For invitations and suggested teams alike, every member confirms personally.') },
      { title: l('Хувийн чат', 'Private chat'), body: l('Ментор эсвэл бусад насанд хүрэгчтэй хувийн чат, хувийн уулзалт хийхгүй. Зөвхөн багийн сувгаар харилцана.', 'No private chats or meetings with mentors or other adults — use the team channel only.') },
      { title: l('Нөөц дууссан', 'Out of stock'), body: l('«Дууссан» эсвэл «Багийн хязгаарт хүрсэн» гэвэл өөр баг буцаахыг хүлээнэ; үлдэгдэл шууд шинэчлэгдэнэ.', 'If you see «Дууссан» or «Багийн хязгаарт хүрсэн», wait for a return; stock updates live.') },
      { title: l('Эрх батлагдаагүй', 'Not admitted yet'), body: l('Эрх батлагдахаас өмнө «Баг» хэсэг харагдахгүй. Төлвөө «Бүртгэл» хэсгээс шалгана.', '«Баг» is hidden until you are admitted. Check your state on «Бүртгэл».') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Баг',
      status: { tone: 'success', text: 'Туршилт-07 · 1 сул байр' },
      rows: [
        { label: l('Гишүүд', 'Members'), value: '№ 12, № 15, № 21' },
        { label: l('Хайж буй', 'Wanted'), value: 'Дизайн' },
        { label: l('Ментор', 'Mentor'), value: 'Жишээ Ментор' },
        { label: l('Захиалга', 'Booking'), value: 'Arduino Uno · 3D принтер 1 · 14:00–14:40' },
      ],
      actions: ['Урилга илгээх', 'Багийн суваг нээх'],
    },
  },
  {
    slug: 'submit',
    index: '03',
    group: 'people',
    title: l('Төсөл илгээх', 'Submit a project'),
    short: l('Төсөл хүлээн авах хугацаанд бүх талбарыг бөглөж илгээгээд EXPO лангууны дугаараа авах.', 'Fill in all required fields, submit during the announced window and get your EXPO booth ID.'),
    audience: l('Багтай, эрх нь батлагдсан Builder.', 'Admitted builders who are in a team.'),
    staff: false,
    start: '/event?role=app&tab=project',
    prerequisites: [
      l('Багтай байх. Баг нэг л төсөл илгээнэ.', 'You are in a team. A team has one submission.'),
      l('Зохион байгуулагч төсөл хүлээн авах цонхыг нээсэн байх. Дуусах цагийг нийтлэгдсэн хөтөлбөрөөс шалгана.', 'Organizers have opened submissions. Check the published programme for the deadline.'),
      l('Өмнө бэлтгэсэн ажил (анхны төлөв, код, материал)-аа хөгжүүлэлт эхлэхээс өмнө мэдүүлсэн байх. Зөвхөн шинээр хийсэн ажлыг үнэлнэ.', 'Prior work (initial state, code, materials) declared before development starts. Only new work is judged.'),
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
        title: l('Нэр, чиглэл, товч танилцуулга', 'Title, category and summary'),
        where: l('Маягтын эхний хэсэг', 'Top of the form'),
        labels: ['Төслийн нэр', 'Чиглэл', 'Дижитал ба AI', 'Шинэ бүтээл ба инженерчлэл', 'Нээлттэй инноваци', 'Товч танилцуулга'],
        body: l('2–80 тэмдэгттэй нэр бичиж, гурван чиглэлийн нэгийг сонгоно. Шагнал чиглэл бүрээр олгогдоно. Анх илгээхээс өмнө чиглэлээ чөлөөтэй сольж болно.', 'Write a 2–80 character title and pick one of the three categories (awards are per category). Before the first submission you may change it freely.'),
        expect: l('Сонгоогүй бол «Төслийн чиглэлээ сонгоно уу.»', 'Without a category you see «Төслийн чиглэлээ сонгоно уу.»'),
      },
      {
        title: l('Асуудал, шийдэл, нотолгоо, хувь нэмэр', 'Problem, solution, evidence, contributions'),
        where: l('Заавал бөглөх талбарууд', 'Required fields'),
        labels: ['Шийдэх асуудал, хэрэглэгч', 'Шийдэл', 'Ажиллах загвар ба туршилтын нотолгоо', 'Гишүүн бүрийн оруулсан хувь нэмэр'],
        body: l('Ямар асуудлыг хэнд шийдэж байгаа, шийдэл хэрхэн ажилладаг, юу ажиллаж байгаа ба хэрхэн туршсан, гишүүн бүр юу хийснийг бичнэ. Дуусаагүй бол аль хэсэг дутууг бичнэ — дуусаагүй төсөл ч оролцоно.', 'Describe the problem and user, how the solution works, what works and how you tested it, and what each member did. If unfinished, say what is missing — unfinished projects still take part.'),
        expect: l('Талбар бүрийн доор зөвлөмж харагдана.', 'Each field shows a hint below it.'),
      },
      {
        title: l('Мэдүүлэг: ментор, өмнөх материал, AI, эх сурвалж', 'Disclosures: mentor, prior work, AI, sources'),
        where: l('Заавал бөглөх талбарууд', 'Required fields'),
        labels: ['Менторын тусламж', 'Өмнө бэлтгэсэн материал', 'AI хэрэглээ', 'Эх сурвалж ба лиценз', 'Цаашдын хөгжүүлэлт'],
        body: l('Ментор юунд тусалсан, арга хэмжээнээс өмнө юу бэлдсэн, ямар AI хэрэгслийг юунд ашиглаж өөрсдөө юу хийсэн, ашигласан сан, загвар, эд анги ба лиценз, дараагийн алхмаа бичнэ. Хамаарахгүй бол «Аваагүй», «Байхгүй», «Ашиглаагүй» гэж бичнэ.', 'State what the mentor helped with, what you prepared before the event, which AI tools you used and what you did yourselves, libraries, templates, parts and licences, and next steps. Write «Аваагүй», «Байхгүй» or «Ашиглаагүй» where nothing applies.'),
        expect: l('Нуусан мэдүүлэг дүрмийн зөрчил. Шүүгчид мэдүүлгийг үнэлгээндээ харгалзана.', 'Hidden disclosures break the rules; judges take them into account.'),
      },
      {
        title: l('Холбоос нэмэх', 'Add a link'),
        where: l('«Холбоос (дор хаяж нэг)»', '«Холбоос (дор хаяж нэг)»'),
        labels: ['Холбоос (дор хаяж нэг)', 'Кодын холбоос (GitHub гэх мэт, https://)', 'Биет төслийн зураг, туршилтын тэмдэглэлийн холбоос (https://)'],
        body: l('Код бүхий төсөлд кодын холбоос, биет төсөлд зураг, туршилтын тэмдэглэлийн холбоосыг https://-ээр эхлүүлж оруулна.', 'Code projects add a source link; physical projects add a link to photos and test notes. Both start with https://.'),
        expect: l('Аль нэг нь хоосон бол илгээх үед «Дутуу: Код эсвэл зураг/тэмдэглэлийн холбоос.» гэж гарна.', 'With neither, submitting shows «Дутуу: Код эсвэл зураг/тэмдэглэлийн холбоос.»'),
      },
      {
        title: l('Ноорог хадгалах', 'Save a draft'),
        where: l('Маягтын доод товч', 'Form buttons'),
        labels: ['Ноорог хадгалах'],
        body: l('Ажлын явцад ноорог хадгална. Ноорог лангууны дугаар авахгүй, шүүгчид харагдахгүй.', 'Save drafts as you go. A draft gets no booth ID and judges do not see it.'),
        expect: l('«Ноорог хадгаллаа. Лангууны дугаар илгээсний дараа гарна.»', '«Ноорог хадгаллаа. Лангууны дугаар илгээсний дараа гарна.»'),
      },
      {
        title: l('Хүлээн авах хугацаанд илгээх', 'Submit during the announced window'),
        where: l('Маягтын доод товч', 'Form buttons'),
        labels: ['Төсөл илгээх', 'Үзэсгэлэн'],
        body: l('«Төсөл илгээх»-ийг дарна. Хугацаа дуусахад илгээсэн хувилбар царцна; демог хаасан жижиг засварыг зөвхөн зохион байгуулагчийн зөвшөөрлөөр хийнэ.', 'Press «Төсөл илгээх». At the deadline the submitted version is frozen; only small demo-blocking fixes with organizer permission.'),
        expect: l('«Үзэсгэлэн» хэсэг нээгдэж, booth-12 маягийн лангууны дугаар гарна. Дахин илгээхэд дугаар өөрчлөгдөхгүй.', '«Үзэсгэлэн» opens with a booth ID such as booth-12. Resubmitting keeps the same ID.'),
      },
      {
        title: l('Чиглэлээ нэг удаа солих', 'Change category once'),
        where: l('«Чиглэл солих хүсэлт»', '«Чиглэл солих хүсэлт»'),
        labels: ['Чиглэл солих хүсэлт', 'Шинэ чиглэл', 'Шалтгаан', 'Хүсэлт илгээх', 'Хянагдаж байна', 'Зөвшөөрсөн'],
        body: l('Илгээсний дараа чиглэлийг хугацаа дуусахаас өмнө, зохион байгуулагчийн зөвшөөрлөөр зөвхөн нэг удаа солино. Шинэ чиглэл, шалтгаанаа бичиж илгээнэ.', 'After submitting, the category can change only once, before the deadline, with organizer approval. Pick the new category and give a reason.'),
        expect: l('«Хүсэлт илгээлээ. Зохион байгуулагч шийдвэрлэнэ.» Төлөв «Хянагдаж байна» → «Зөвшөөрсөн» эсвэл «Татгалзсан».', '«Хүсэлт илгээлээ. Зохион байгуулагч шийдвэрлэнэ.» State «Хянагдаж байна» → «Зөвшөөрсөн» or «Татгалзсан».'),
      },
      {
        title: l('EXPO ба финал', 'EXPO and the final'),
        where: l('«Үзэсгэлэн» · дугаартай ширээ', '«Үзэсгэлэн» · numbered table'),
        labels: ['Үзэсгэлэн'],
        body: l('Нийтлэгдсэн EXPO хуваарийн дагуу дугаартай ширээгээ бэлдэнэ. Үзэсгэлэнгийн үеэр ширээнд багийн нэг сурагч байж, ажиллаж буй демо үзүүлнэ. Шүүгчид маршрутаар явж бие даан үнэлнэ. Чиглэл бүрээс 2 хүртэлх финалист 5 минут илтгэж, 3 минут асуултад хариулна.', 'Set up your numbered table at the time shown in the published EXPO schedule. During the expo, one student stays at the table to show a working demo while judges follow their routes. Up to two finalists per category then pitch 5 minutes plus 3 minutes of Q&A.'),
        expect: l('Финалчид болон албан ёсны дүн баталгаажсаны дараа /stage/leaderboard дэлгэцэнд гарна. Үзэгчдийн санал оноонд нөлөөлөхгүй.', 'Finalists and official results appear on /stage/leaderboard once confirmed. Audience votes do not affect scores.'),
      },
    ],
    pitfalls: [
      { title: l('Цонх хаалттай', 'Window closed'), body: l('«Төсөл хүлээн авах цонх хаалттай.» гэвэл зарласан цагийг хүлээнэ. Зарласан хугацаа дууссан бол шинээр хүлээн авахгүй.', 'If you see «Төсөл хүлээн авах цонх хаалттай.», wait for the announced time. New submissions are not accepted after the announced deadline.') },
      { title: l('Баг байхгүй', 'No team yet'), body: l('Багтай болоогүй бол «Эхлээд баг бүрдүүлэх» товч гарна.', 'Without a team you see «Эхлээд баг бүрдүүлэх».') },
      { title: l('Дутуу талбар', 'Missing fields'), body: l('«Дутуу: …» гэвэл жагсаасан талбаруудыг бөглөнө. Ноорог хадгалахад бүх талбар шаардахгүй.', 'If you see «Дутуу: …», fill in the listed fields. Drafts can be saved incomplete.') },
      { title: l('Шүүгч томилогдсоны дараа засах', 'Editing after judges are assigned'), body: l('Шүүгч томилогдсоны дараа өөрчлөх боломжгүй. Илгээхээсээ өмнө сайн шалгана.', 'Changes are impossible once judges are assigned. Check before submitting.') },
      { title: l('Холбоо барих мэдээлэл', 'Contact details'), body: l('«Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.» гэвэл утас, имэйлийг устгана.', 'If you see «Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.», remove phone numbers and emails.') },
      { title: l('Чиглэлийг хоёр дахь удаа солих', 'A second category change'), body: l('Чиглэлийг зөвхөн нэг удаа, хугацаа дуусахаас өмнө солино.', 'The category changes only once, before the deadline.') },
    ],
    example: {
      space: 'Оролцогч',
      heading: 'Үзэсгэлэн',
      status: { tone: 'success', text: 'booth-12' },
      rows: [
        { label: l('Баг', 'Team'), value: 'Туршилт-07' },
        { label: l('Төслийн нэр', 'Project'), value: 'Ухаалаг хүлэмж (жишээ)' },
        { label: l('Чиглэл', 'Category'), value: 'Шинэ бүтээл ба инженерчлэл' },
        { label: l('Өмнө бэлтгэсэн материал', 'Prior material'), value: 'Мэдрэгчийн судалгааны тэмдэглэл' },
        { label: l('AI хэрэглээ', 'AI use'), value: 'Кодын алдаа тайлбарлуулахад' },
      ],
    },
  },
  {
    slug: 'mentor',
    index: '04',
    group: 'people',
    title: l('Ментороор хүсэлт гаргах', 'Apply as a mentor'),
    short: l('Насанд хүрсэн мэргэжилтэн хүсэлт илгээж, урилгаар менторын самбарт орон, автоматаар хуваарилсан багуудтайгаа хяналттай сувгаар ажиллах.', 'An adult expert applies, enters the mentor desk by invitation and works with automatically assigned teams in supervised channels.'),
    audience: l(
      '18 нас хүрсэн, сурагчдад зөвлөх ур чадвартай хүн. Менторын 20 байр оролцогчийн 100 суудлаас тусдаа.',
      'Adults with skills to guide students. The 20 mentor slots are separate from the 100 student seats.',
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
        title: l('Маягтыг бөглөж илгээх', 'Fill in and send the form'),
        where: l('«Менторын хүсэлт»', '«Менторын хүсэлт»'),
        labels: ['Энгэрийн үнэмлэх дээр хэвлэх нэр', 'Зөвлөх ур чадвар', 'Миний туршлага, багт хэрхэн туслах вэ?', 'Би 18 нас хүрсэн, дүрэм болон нууцлалын нөхцөлийг зөвшөөрч байна', 'Менторын хүсэлт илгээх'],
        body: l('Үнэмлэх дээр хэвлэх нэр, ур чадвараа (Код, Дизайн, Электроник, Судалгаа, Илтгэл, AI) сонгож, туршлагаа бичнэ. Дүрмийг уншиж тэмдэглээд илгээнэ.', 'Enter your badge name, tick your skills (Код, Дизайн, Электроник, Судалгаа, Илтгэл, AI), describe your experience, accept the rules and send.'),
        expect: l('«Менторын хүсэлтийг хүлээн авлаа. Эрх нээгдээгүй.»', '«Менторын хүсэлтийг хүлээн авлаа. Эрх нээгдээгүй.»'),
      },
      {
        title: l('Шалгалтыг хүлээх', 'Wait for review'),
        where: l('Зохион байгуулагч', 'Organizers'),
        labels: ['Менторын хүсэлтийг хүлээн авлаа'],
        body: l('Зохион байгуулагч нас, мэргэжлийн тохироо, хамгааллын нөхцөлийг шалгаж, админ дансыг урилгад зөвшөөрнө. Дахин илгээх шаардлагагүй.', 'Organizers check age, fit and safeguarding; an admin then approves your account for an invitation. No need to apply again.'),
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
        expect: l('«Ментор · Урилга» гарч, «Урилга хүлээн авах»-ыг дарахад менторын самбар нээгдэнэ.', '«Ментор · Урилга» appears; «Урилга хүлээн авах» opens the mentor desk.'),
      },
      {
        title: l('Ажлын хэсгээ сонгох', 'Pick your workspace'),
        where: l('/event · «Ажлын хэсгээ сонгоно уу»', '/event · «Ажлын хэсгээ сонгоно уу»'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Ментор', 'Миний багууд'],
        body: l('Нэвтрэх бүрт эрхүүдийн жагсаалтаас «Ментор»-ыг сонгоно. Эрх бүр өөрийн хаягаар нээгдэнэ.', 'After each sign-in pick «Ментор» in the workspace list. Each role opens on its own address.'),
        expect: l('«Миний багууд» нээгдэнэ. Хуваарилаагүй бол «Одоогоор баг хуваарилаагүй.»', '«Миний багууд» opens. Without assignments: «Одоогоор баг хуваарилаагүй.»'),
      },
      {
        title: l('Автомат хуваарилалтад чиглэлээ тохируулах', 'Set your category for automatic assignment'),
        where: l('«Миний багууд»', '«Миний багууд»'),
        labels: ['Миний чиглэл (автомат хуваарилалтад)', 'Чиглэл хадгалах', 'Миний мэргэшил', 'Хадгалах'],
        body: l('Зохион байгуулагч менторыг багийн чиглэл, ур чадвар, бодит хэрэгцээгээр автоматаар хуваарилна. Чиглэл, мэргэшлээ шинэчилбэл тохироо сайжирна. Нэг ментор 2-оос олон багт хуваарилагдахгүй.', 'Organizers assign mentors automatically by team category, skills and actual needs. Keeping your category and skills current improves the match. A mentor never gets more than two teams.'),
        expect: l('«Хадгаллаа.»', '«Хадгаллаа.»'),
      },
      {
        title: l('Багуудтайгаа хяналттай сувгаар ажиллах', 'Work with your teams in supervised channels'),
        where: l('«Миний багууд» · «Багийн сувгууд»', '«Миний багууд» · «Багийн сувгууд»'),
        labels: ['Багийн сувгууд', 'Багийн суваг нээх', 'Мэдээлэх', 'Зохион байгуулагчид харагдах тэмдэглэл'],
        body: l('Багтай зөвхөн нээлттэй, зохион байгуулагчдын хяналттай сувгаар харилцана: хувийн чат, хувийн уулзалт, хувийн мэдээлэл цуглуулахыг хориглоно. Код, дизайн, туршилтад хамт ажиллаж болно, гэхдээ сурагчдын санаа, шийдвэрийг орлохгүй; тусламжаа баг мэдүүлнэ.', 'Talk to teams only in open, organizer-supervised channels: no private chats, private meetings or collecting personal data. You may co-work on code, design and tests but never replace the students’ ideas or decisions; the team declares your help.'),
        expect: l('Тэмдэглэлд хүүхдийн хувийн мэдээлэл бичихгүй. «Хадгаллаа.»', 'Notes never hold a child’s personal details. «Хадгаллаа.»'),
      },
    ],
    pitfalls: [
      { title: l('Менторын 20 байр дүүрсэн', 'All 20 mentor slots are full'), body: l('«Менторын 20 байр дүүрсэн. Дахин илгээх шаардлагагүй.» гэж харагдана.', 'You see «Менторын 20 байр дүүрсэн. Дахин илгээх шаардлагагүй.»') },
      { title: l('18 нас хүрээгүй', 'Under 18'), body: l('Ментор зөвхөн насанд хүрсэн хүн. Сурагч бол Builder-ээр бүртгүүлнэ.', 'Mentors must be adults. Students register as builders.') },
      { title: l('Хоёроос олон баг', 'More than two teams'), body: l('Гурав дахь багийг хуваарилахгүй.', 'A third team is refused.') },
      { title: l('Урилгын код ажиллахгүй', 'Invitation code fails'), body: l('«Урилга, бүртгэл эсвэл хоёр алхамт баталгаажуулалтаа шалгана уу.» гэвэл 24 цагийн хугацаа, зөвшөөрсөн данс, хоёр алхамт баталгаажуулалтаа шалгана.', 'If you see «Урилга, бүртгэл эсвэл хоёр алхамт баталгаажуулалтаа шалгана уу.», check the 24-hour validity, the approved account and two-step verification.') },
      { title: l('Шүүгч, шагналын гишүүн биш', 'Not a judge or prize member'), body: l('Ментор шагналын гишүүн болохгүй, өөрийн болон шууд холбоотой багийг шүүхгүй.', 'Mentors are not prize members and never judge their own or directly related teams.') },
      { title: l('Хувийн холбоо', 'Private contact'), body: l('Сурагчтай хувийн чат, утсаар холбогдохгүй. Хүүхдийн мэдээлэл шаардахгүй.', 'No private chats or calls with students. Never ask for a child’s details.') },
    ],
    example: {
      space: 'Ментор',
      heading: 'Миний багууд',
      status: { tone: 'info', text: 'Ачаалал · 1/2 баг' },
      rows: [
        { label: l('Баг', 'Team'), value: 'Туршилт-07 · booth-12' },
        { label: l('Чиглэл', 'Category'), value: 'Шинэ бүтээл ба инженерчлэл' },
        { label: l('Хайж буй', 'Wanted'), value: 'Электроник' },
        { label: l('Зохион байгуулагчид харагдах тэмдэглэл', 'Note for organizers'), value: 'Тэжээлийн хэлхээг хамт шалгасан.' },
      ],
      actions: ['Багийн суваг нээх', 'Хадгалах'],
    },
  },
  {
    slug: 'checkin',
    index: '05',
    group: 'staff',
    title: l('QR ирц, гарц бүртгэх', 'QR check-in and check-out'),
    short: l('Ирцийн ажилтан QR эсвэл кодоор ирц, гарц, дахин орохыг бүртгэж, хүүхдийг зөвшөөрөгдсөн насанд хүрэгчид хүлээлгэн өгөх.', 'Check-in staff record arrival, exit and re-entry by QR or code and hand children over only to authorised adults.'),
    audience: l('Админ «Ирц» эрх олгосон ажилтан, сайн дурын ажилтан.', 'Staff and volunteers granted the «Ирц» role by an admin.'),
    staff: true,
    start: '/event?role=checkin',
    prerequisites: [
      l('Имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай данс ба «Ирц» эрх.', 'An account with verified email, two-step verification and the «Ирц» role.'),
      l('Зохион байгуулагч арга хэмжээг эхлүүлсэн байх («Эхлүүлэх»).', 'Organizers have started the event («Эхлүүлэх»).'),
      l('Камертай утас эсвэл таблет. Интернэт тасарвал баталсан цаасан бүртгэл.', 'A phone or tablet with a camera; the approved paper log if offline.'),
    ],
    steps: [
      {
        title: l('«Ирц» ажлын хэсгийг нээх', 'Open the «Ирц» workspace'),
        where: l('/event?role=checkin', '/event?role=checkin'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Ирц', 'Ирц бүртгэх'],
        body: l('Нэвтрээд «Ажлын хэсгээ сонгоно уу» жагсаалтаас «Ирц»-ийг сонгоно.', 'Sign in and pick «Ирц» in «Ажлын хэсгээ сонгоно уу».'),
        expect: l('«Ирц бүртгэх» нээгдэнэ. Эхлээгүй бол «Ирц авах үе эхлээгүй. Зохион байгуулагч арга хэмжээг эхлүүлсний дараа уншуулна.»', '«Ирц бүртгэх» opens. Before the start: «Ирц авах үе эхлээгүй. Зохион байгуулагч арга хэмжээг эхлүүлсний дараа уншуулна.»'),
      },
      {
        title: l('Чиглэлээ сонгох', 'Choose the direction'),
        where: l('«Бүртгэлийн чиглэл»', '«Бүртгэлийн чиглэл»'),
        labels: ['Бүртгэлийн чиглэл', 'Ирэх', 'Гарах'],
        body: l('Орох хаалган дээр «Ирэх», гарах хаалган дээр «Гарах»-ыг сонгоно. Сонгосон нь бараан өнгөөр тодорно.', 'Choose «Ирэх» at the entrance and «Гарах» at the exit. The chosen one turns dark.'),
        expect: l('Товчны нэр «Ирц бүртгэх» эсвэл «Гарсныг бүртгэх» болно.', 'The button reads «Ирц бүртгэх» or «Гарсныг бүртгэх».'),
      },
      {
        title: l('QR уншуулах', 'Scan the QR'),
        where: l('«Камераар уншуулах»', '«Камераар уншуулах»'),
        labels: ['Камераар уншуулах', 'Камер хаах'],
        body: l('«Камераар уншуулах»-ыг дарж оролцогчийн тасалбарын QR-ыг камерт харуулна. Зураг авахгүй, тасалбарыг хадгалахгүй.', 'Press «Камераар уншуулах» and hold the ticket QR to the camera. Do not photograph or keep tickets.'),
        expect: l('Ногоон хайрцагт «Ирц бүртгэгдлээ», оролцогчийн нэр, цаг гарна.', 'A green box shows «Ирц бүртгэгдлээ» with the name and time.'),
      },
      {
        title: l('Кодыг гараар оруулах', 'Type the code by hand'),
        where: l('«Тасалбарын код гараар»', '«Тасалбарын код гараар»'),
        labels: ['Тасалбарын код гараар', 'Ирц бүртгэх'],
        body: l('Камер уншихгүй бол тасалбар дээрх HTD-XXXX-XXXX-XXXX кодыг бичээд «Ирц бүртгэх»-ийг дарна.', 'If the camera fails, type the HTD-XXXX-XXXX-XXXX code and press «Ирц бүртгэх».'),
        expect: l('Хэлбэр буруу бол «Код HTD-XXXX-XXXX-XXXX хэлбэртэй байна.»', 'A malformed code shows «Код HTD-XXXX-XXXX-XXXX хэлбэртэй байна.»'),
      },
      {
        title: l('Хариуг уншиж шийдэх', 'Read the result and act'),
        where: l('Үр дүнгийн хайрцаг', 'Result box'),
        labels: ['Аль хэдийн дотор байна', 'Хүчингүй код', 'Оролцох эрх баталгаажаагүй'],
        body: l('«Аль хэдийн дотор байна» бол дахин бүртгэх шаардлагагүй. «Хүчингүй код» эсвэл «Оролцох эрх баталгаажаагүй» бол нэвтрүүлэхгүй, зохион байгуулагчид шилжүүлнэ. Зөвшөөрөлгүй хүнийг оруулахгүй.', '«Аль хэдийн дотор байна» needs no action. For «Хүчингүй код» or «Оролцох эрх баталгаажаагүй» do not admit; refer to an organizer. Nobody without consent enters.'),
        expect: l('Хайрцгийн өнгө ба тайлбар дараагийн алхмыг хэлнэ.', 'The box colour and hint tell you what to do next.'),
      },
      {
        title: l('Гарц бүртгэх, хүүхдийг хүлээлгэн өгөх', 'Record exit and hand children over'),
        where: l('«Гарах»', '«Гарах»'),
        labels: ['Гарах', 'Гарсныг бүртгэх', 'Гарсныг бүртгэлээ'],
        body: l('18 нас хүрээгүй оролцогчийг баталсан журмын дагуу асран хамгаалагч эсвэл зөвшөөрөгдсөн хүнд хүлээлгэн өгсний дараа л гарсныг бүртгэнэ. Эрт гарвал хүүхэд хамгааллын хариуцагчид мэдэгдэнэ.', 'Record a minor’s exit only after the approved hand-over to a guardian or authorised adult. Report early leave to the safeguarding lead.'),
        expect: l('«Гарсныг бүртгэлээ» ба «Насанд хүрээгүй оролцогч: асран хамгаалагч эсвэл зөвшөөрөгдсөн хүнд хүлээлгэн өгсөн эсэхийг шалгана уу.»', '«Гарсныг бүртгэлээ» with the reminder to confirm the hand-over.'),
      },
      {
        title: l('Дахин орох', 'Re-entry'),
        where: l('«Ирэх»', '«Ирэх»'),
        labels: ['Ирэх', 'Дахин орлоо'],
        body: l('Гарсан оролцогч буцаж ирвэл «Ирэх» горимоор дахин уншуулна. Ирц, гарц, дахин орох бүр аудитад бүртгэгдэнэ.', 'When someone who left comes back, scan again in «Ирэх». Every check-in, exit and re-entry is audited.'),
        expect: l('«Дахин орлоо» — «Өмнө нь гарсан оролцогч буцаж орсныг бүртгэлээ.»', '«Дахин орлоо» — the return is recorded.'),
      },
      {
        title: l('Одоогийн байдлыг хянах', 'Watch the live totals'),
        where: l('«Одоогийн байдал» · «Миний сүүлийн уншуулалт»', '«Одоогийн байдал» · «Миний сүүлийн уншуулалт»'),
        labels: ['Одоогийн байдал', 'Дотор', 'Гарсан', 'Ирээгүй', 'Миний сүүлийн уншуулалт'],
        body: l('Доторх, гарсан, ирээгүй хүний тоо болон таны сүүлийн уншуулалт харагдана. Зөвхөн нэр харагдана — холбоо барих, асран хамгаалагчийн мэдээлэл гарахгүй.', 'See how many are inside, left or not arrived, and your recent scans. Only names are shown — no contact or guardian details.'),
        expect: l('Тоо 15 секунд тутам шинэчлэгдэнэ.', 'Totals refresh every 15 seconds.'),
      },
    ],
    pitfalls: [
      { title: l('Ороогүй хүний гарц', 'Exit without check-in'), body: l('«Ирц бүртгэгдээгүй» гэвэл эхлээд «Ирэх» горимоор ирцийг бүртгэнэ.', 'If you see «Ирц бүртгэгдээгүй», record the check-in first in «Ирэх».') },
      { title: l('Давхар уншуулалт', 'Double scan'), body: l('«Гарсныг өмнө бүртгэсэн» эсвэл «Аль хэдийн дотор байна» нь алдаа биш — дахин бүртгэхгүй.', '«Гарсныг өмнө бүртгэсэн» or «Аль хэдийн дотор байна» is not an error; nothing more is recorded.') },
      { title: l('Сүлжээ тасарсан', 'Network down'), body: l('«Сүлжээний алдаа. Дахин оролдоно уу.» үргэлжилбэл баталсан цаасан бүртгэлийг хэрэглэж, дараа нь зохион байгуулагчид өгнө.', 'If «Сүлжээний алдаа. Дахин оролдоно уу.» persists, use the approved paper log and hand it to organizers.') },
      { title: l('Тасалбар дамжуулах', 'Shared tickets'), body: l('Тасалбар хувийнх. Нэр таарахгүй бол нэвтрүүлэхгүй, зохион байгуулагчид мэдэгдэнэ.', 'Tickets are personal. If the name does not match, do not admit; tell an organizer.') },
      { title: l('Хүүхдийг хэнд өгөх', 'Who may collect a child'), body: l('Зөвхөн асран хамгаалагч эсвэл зөвшөөрөгдсөн насанд хүрэгчид. Эргэлзвэл хүүхэд хамгааллын хариуцагчийг дуудна.', 'Only a guardian or authorised adult. When in doubt call the safeguarding lead.') },
    ],
    example: {
      space: 'Ирц',
      heading: 'Ирц бүртгэх',
      status: { tone: 'success', text: 'Ирц бүртгэгдлээ' },
      rows: [
        { label: l('Нэр', 'Name'), value: 'Туршилт Сурагч' },
        { label: l('Цаг', 'Time'), value: '07:12' },
        { label: l('Дотор', 'Inside'), value: '87' },
        { label: l('Ирээгүй', 'Not arrived'), value: '63' },
      ],
      actions: ['Ирэх', 'Гарах', 'Ирц бүртгэх'],
    },
  },
  {
    slug: 'judge',
    index: '06',
    group: 'staff',
    title: l('Шүүгч EXPO ба финалд үнэлэх', 'Judge the EXPO and the final'),
    short: l('Маршрутаараа лангуу хайж, тав шалгуурыг алхамтайгаар үнэлж, ноорог хадгалан, шалгаад батлан түгжих; зөрчил байвал татгалзах.', 'Find booths on your route, score five criteria with steppers, save drafts, review, then confirm and lock; recuse on conflicts.'),
    audience: l('Урилгаар томилогдсон 5 шүүгч.', 'The five invited judges.'),
    staff: true,
    start: '/event?role=judge',
    prerequisites: [
      l('Урилга хүлээн авсан, имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай шүүгчийн данс.', 'A judge account that accepted its invitation, with verified email and two-step verification.'),
      l('Зохион байгуулагч таны маршрутыг баталж, шүүлтийн үеийг нээсэн байх.', 'Organizers have approved your route and opened the round.'),
      l('Аль багтай холбоотой (менторласан, гэр бүл, санхүү, байгууллага, нэг сургууль) эсэхээ урьдчилан мэдэх.', 'Know in advance which teams you are linked to (mentored, family, financial, organisation, same school).'),
    ],
    steps: [
      {
        title: l('«Миний үнэлгээ»-г нээх', 'Open «Миний үнэлгээ»'),
        where: l('«Шүүгч» · «Миний үнэлгээ»', '«Шүүгч» · «Миний үнэлгээ»'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Шүүгч', 'Миний үнэлгээ'],
        body: l('Нэвтэрч «Ажлын хэсгээ сонгоно уу» жагсаалтаас «Шүүгч»-ийг сонгоно.', 'Sign in and pick «Шүүгч» in «Ажлын хэсгээ сонгоно уу».'),
        expect: l('«8 төсөл танд хуваарилагдсан» гэх мэт. Томилоогүй бол «Танд шүүх төсөл хуваарилаагүй байна.»', 'A line such as «8 төсөл танд хуваарилагдсан». Without assignments: «Танд шүүх төсөл хуваарилаагүй байна.»'),
      },
      {
        title: l('Шүүлтийн үеэ сонгох', 'Pick the round'),
        where: l('«Шүүлтийн үе»', '«Шүүлтийн үе»'),
        labels: ['Шүүлтийн үе'],
        body: l('EXPO ба финал тусдаа үе: «EXPO · …», «Финал · …». Одоо үнэлж буй үеэ сонгоно.', 'EXPO and the final are separate rounds: «EXPO · …» and «Финал · …». Pick the one you are scoring.'),
        expect: l('Хаалттай бол «Шүүлт хараахан нээгдээгүй.»', 'If not yet open: «Шүүлт хараахан нээгдээгүй.»'),
      },
      {
        title: l('Явцаа харах', 'Check your progress'),
        where: l('«Үнэлгээний явц»', 'Progress'),
        labels: ['Үлдсэн', 'Ноорог', 'Батлагдсан', 'Татгалзсан'],
        body: l('Маршрут тань лангууны дарааллаар, зөрчилгүй, ачааллыг тэнцүүлж гарсан. Дээд хэсэгт үлдсэн, ноорог, батлагдсан, татгалзсан төслийн тоо харагдана. Нэг үнэлгээнд ойролцоогоор 5 минут.', 'Your route follows booth order, avoids conflicts and balances load. The top shows remaining, draft, confirmed and recused counts. Allow about 5 minutes per evaluation.'),
        expect: l('«Үлдсэн» 0 болтол үргэлжлүүлнэ.', 'Continue until «Үлдсэн» reaches 0.'),
      },
      {
        title: l('Лангуу хайх', 'Find the booth'),
        where: l('«Лангуу, төсөл эсвэл багийн нэр»', '«Лангуу, төсөл эсвэл багийн нэр»'),
        labels: ['Лангуу, төсөл эсвэл багийн нэр', 'Үнэлэх'],
        body: l('«12», «booth-12», төсөл эсвэл багийн нэрээр хайна. Зөвхөн танд хуваарилсан төслүүд гарна. Картын «Үнэлэх»-ийг дарна.', 'Search «12», «booth-12», a project or team name. Only projects assigned to you appear. Press «Үнэлэх» on the card.'),
        expect: l('«booth-12 · Туршилт-07» карт нээгдэж, «Төслийн тайлбар» харагдана.', 'The «booth-12 · Туршилт-07» card opens with «Төслийн тайлбар».'),
      },
      {
        title: l('Зөрчил байвал татгалзах', 'Recuse on a conflict'),
        where: l('«Ашиг сонирхлын зөрчил мэдэгдэх»', '«Ашиг сонирхлын зөрчил мэдэгдэх»'),
        labels: ['Ашиг сонирхлын зөрчил мэдэгдэх', 'Шалтгаан', 'Менторлосон баг', 'Гэр бүл, ураг төрөл', 'Нэг сургууль', 'Тайлбар (заавал биш)', 'Шүүхээс татгалзах'],
        body: l('Багтай холбоотой бол шалтгааны төрлийг сонгож «Шүүхээс татгалзах»-ыг дарна. Нөөц шүүгч таны оронд үнэлнэ.', 'If linked to the team, pick the reason and press «Шүүхээс татгалзах». A reserve judge takes your place.'),
        expect: l('«Зөрчил бүртгэгдэж, та энэ багаас татгалзлаа.» Карт «Татгалзсан».', '«Зөрчил бүртгэгдэж, та энэ багаас татгалзлаа.» The card reads «Татгалзсан».'),
      },
      {
        title: l('Тав шалгуураар оноо өгөх', 'Score the five criteria'),
        where: l('«Оноо өгөх»', '«Оноо өгөх»'),
        labels: ['Асуудал ба хэрэглэгчийн хэрэгцээ', 'Ажиллагаа ба туршилт', 'Шинэлэг байдал', 'Сурагчийн ойлголт ба бодит оролцоо', 'Хөгжих боломж ба танилцуулга', '−', '+', 'Санал (заавал биш · зөвхөн зохион байгуулагчид харна)'],
        body: l('Шалгуур бүрд «−»/«+» товч, гулсуур эсвэл тоогоор 0–10 оноо өгнө. Жин 20/25/15/25/15 тул дүн 100 оноонд шилжинэ. Нотолгоогүй бол 0, хэсэгчилсэн бол хувь тэнцүүлнэ.', 'Give 0–10 per criterion with «−»/«+», the slider or a number. Weights 20/25/15/25/15 turn it into 100 points. No evidence = 0; partial = proportional.'),
        expect: l('«Нийт 74 / 100 · 5/5 шалгуур» гэх мэт.', 'For example «Нийт 74 / 100 · 5/5 шалгуур».'),
      },
      {
        title: l('Ноорог хадгалах', 'Save a draft'),
        where: l('Картын товч', 'Card buttons'),
        labels: ['Ноорог хадгалах'],
        body: l('Дараагийн лангуу руу явахаас өмнө ноорог хадгална. Ноорог дүнд тооцогдохгүй, тэг гэж ч тооцогдохгүй.', 'Save a draft before moving on. Drafts are not counted — and never counted as zero.'),
        expect: l('«Ноорог хадгалагдлаа. Дараа үргэлжлүүлж болно (дүнд тооцогдохгүй).»', '«Ноорог хадгалагдлаа. Дараа үргэлжлүүлж болно (дүнд тооцогдохгүй).»'),
      },
      {
        title: l('Үнэлгээ шалгах', 'Review the score'),
        where: l('«Үнэлгээ шалгах»', '«Үнэлгээ шалгах»'),
        labels: ['Үнэлгээ шалгах', 'Үнэлгээг шалгах', 'Энэ багтай ашиг сонирхлын зөрчилгүй. Оноо эцсийнх бөгөөд батласны дараа өөрчлөхгүй.', 'Засах'],
        body: l('Бүх шалгуурт оноо өгсний дараа «Үнэлгээ шалгах»-ыг дарна. Шалгуур бүрийн оноо, нийт дүн, саналаа нягталж, зөрчилгүйгээ тэмдэглэнэ. Өөрчлөх бол «Засах».', 'With every criterion scored press «Үнэлгээ шалгах». Check each criterion, the total and your comment, then tick the no-conflict box. Use «Засах» to change.'),
        expect: l('«Үнэлгээг шалгах» хүснэгтэд шалгуур бүрийн оноо ба «Нийт» харагдана.', 'The «Үнэлгээг шалгах» table shows each criterion and «Нийт».'),
      },
      {
        title: l('Батлаад түгжих', 'Confirm and lock'),
        where: l('«Батлаад түгжих»', '«Батлаад түгжих»'),
        labels: ['Батлаад түгжих', 'Батлагдсан'],
        body: l('«Батлаад түгжих»-ийг дарна. Түгжсэн үнэлгээ л хүчинтэй. Засвар шаардлагатай бол зохион байгуулагч шалтгаан бүртгэж нээнэ.', 'Press «Батлаад түгжих». Only locked evaluations are valid. If a correction is needed an organizer reopens it with a recorded reason.'),
        expect: l('«Үнэлгээ баталгаажиж түгжигдлээ.» Карт «Батлагдсан».', '«Үнэлгээ баталгаажиж түгжигдлээ.» The card reads «Батлагдсан».'),
      },
      {
        title: l('Финалын тайз', 'The stage final'),
        where: l('«Шүүлтийн үе» · «Финал · …»', '«Шүүлтийн үе» · «Финал · …»'),
        labels: ['Шүүлтийн үе'],
        body: l('Нийтлэгдсэн хөтөлбөрийн дагуу чиглэл бүрээс 2 хүртэлх финалист зарлагдана. Баг бүр 5 минут илтгэж, 3 минут асуултад хариулна. Финалын үеийг сонгож ижил шалгуураар бие даан үнэлнэ. Үзэгчдийн санал оноонд нөлөөлөхгүй.', 'Up to two finalists per category are announced according to the published programme. Each pitches for 5 minutes and answers questions for 3 minutes. Select the final round and score independently with the same rubric. Audience votes do not count.'),
        expect: l('Финалын төслүүд жагсана; дүн /stage/leaderboard-д зөвхөн баталгаажсаны дараа гарна.', 'Final projects are listed; results reach /stage/leaderboard only after confirmation.'),
      },
    ],
    pitfalls: [
      { title: l('Оноо дутуу', 'Missing scores'), body: l('«Бүх шалгуурт оноо өгнө үү.» гэвэл хоосон шалгуурыг бөглөнө.', 'If you see «Бүх шалгуурт оноо өгнө үү.», fill the empty criteria.') },
      { title: l('Шүүлт хаалттай', 'Round closed'), body: l('«Шүүлт хаалттай.» гэвэл зохион байгуулагч үеийг нээгээгүй эсвэл хаасан.', '«Шүүлт хаалттай.» means the round is not open or already closed.') },
      { title: l('Нэг сургууль', 'Same school'), body: l('Багийн гишүүнтэй нэг сургуулийнх бол «Нэг сургууль»-иар татгалзана. Зохион байгуулагч таны сургуулийг нууцаар бүртгэж маршрутаас хасна.', 'If you share a school with a member, recuse with «Нэг сургууль». Organizers also record your school privately to keep it off your route.') },
      { title: l('Түгжсэн оноо засах', 'Changing a locked score'), body: l('«Үнэлгээ баталгаажиж түгжигдсэн. Засвар шаардлагатай бол зохион байгуулагчид хандана уу.»', 'Locked scores change only if an organizer reopens them with a recorded reason.') },
      { title: l('Гурваас цөөн үнэлгээ', 'Fewer than three scores'), body: l('Төсөл бүрд дор хаяж 3 хүчинтэй үнэлгээ хэрэгтэй; дутвал нөөц шүүгч томилно, дүн нийтлэгдэхгүй.', 'Each project needs at least three valid scores; reserve judges fill gaps and results wait.') },
      { title: l('Оноо хуваалцах', 'Sharing scores'), body: l('Оноо, саналаа сурагч, эцэг эх, бусад шүүгчид дүн нийтлэхээс өмнө хэлэхгүй. Шүүгчид нөлөөлөх оролдлогыг мэдэгдэнэ.', 'Never share scores or comments before publication. Report any attempt to influence you.') },
    ],
    example: {
      space: 'Шүүгч',
      heading: 'Миний үнэлгээ',
      status: { tone: 'info', text: 'booth-12 · Туршилт-07 · Ноорог' },
      rows: [
        { label: l('Асуудал ба хэрэглэгчийн хэрэгцээ · 20', 'Problem & user need · 20'), value: '8' },
        { label: l('Ажиллагаа ба туршилт · 25', 'Functionality & testing · 25'), value: '7' },
        { label: l('Шинэлэг байдал · 15', 'Originality · 15'), value: '9' },
        { label: l('Сурагчийн ойлголт ба бодит оролцоо · 25', 'Student understanding & contribution · 25'), value: '6' },
        { label: l('Хөгжих боломж ба танилцуулга · 15', 'Growth potential & presentation · 15'), value: '8' },
      ],
      actions: ['Ноорог хадгалах', 'Үнэлгээ шалгах', 'Батлаад түгжих'],
      note: l('Тооцоо: (8×20 + 7×25 + 9×15 + 6×25 + 8×15) ÷ 10 = 74 / 100', 'Weighted: (8×20 + 7×25 + 9×15 + 6×25 + 8×15) ÷ 10 = 74 / 100'),
    },
  },
  {
    slug: 'organizer',
    index: '07',
    group: 'staff',
    title: l('Зохион байгуулагч эвентийг удирдах', 'Run the event as an organizer'),
    short: l('Ажлын самбар, сургууль, хүсэлт, баг ба менторын автомат хуваарилалт, тоног төхөөрөмж, үе шат, EXPO, шүүлтийн маршрут, түншийн лого.', 'Task board, schools, requests, automatic team and mentor allocation, equipment, phases, EXPO, judging routes and partner logos.'),
    audience: l('Албан ёсоор томилогдсон зохион байгуулагч.', 'Officially appointed organizers.'),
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
        where: l('/event · «Ажлын хэсгээ сонгоно уу»', '/event · «Ажлын хэсгээ сонгоно уу»'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Зохион байгуулагч', 'Ажлын жагсаалт'],
        body: l('Нэвтэрч жагсаалтаас «Зохион байгуулагч»-ийг сонгоно. Эрх бүр өөрийн хаягаар нээгдэнэ.', 'Sign in and pick «Зохион байгуулагч». Each role opens on its own address.'),
        expect: l('«Ажлын жагсаалт» дээр «Батлагдсан», «Хянах хүсэлт», «Хүлээлэг», «Баг», «Ментор», «Сургууль», «Ирсэн», «Одоо байгаа» тоо.', '«Ажлын жагсаалт» shows totals such as «Батлагдсан», «Хянах хүсэлт», «Хүлээлэг», «Баг», «Ментор», «Сургууль», «Ирсэн», «Одоо байгаа».'),
      },
      {
        title: l('Ажлын самбар', 'Task board'),
        where: l('«Ажлын жагсаалт» · «Ажлын самбар»', '«Ажлын жагсаалт» · «Ажлын самбар»'),
        labels: ['Ажлын самбар', 'Ажил', 'Ач холбогдол', 'Хариуцагч', 'Дуусах огноо (заавал биш)', 'Ажил нэмэх', 'Минийх', 'Бүгд', 'Хугацаа хэтэрсэн', 'Дууссан'],
        body: l('Ажил нэмж, ач холбогдол (P1–P4), хариуцагч, хугацаа ононо. Харагдацаар шүүнэ. Танд оноосон ажил «Надад оноосон ажил» хэсэгт гарна.', 'Add tasks with priority (P1–P4), assignee and due time; filter by view. Tasks assigned to you appear under «Надад оноосон ажил».'),
        expect: l('«Ажил нэмэгдлээ.» Хугацаа хэтэрсэн нь «Хугацаа хэтэрсэн · …» гэж тэмдэглэгдэнэ.', '«Ажил нэмэгдлээ.» Overdue tasks are marked «Хугацаа хэтэрсэн · …».'),
      },
      {
        title: l('Батлагдсан сургуулийн жагсаалт', 'Approved school list'),
        where: l('«Сургууль»', '«Сургууль»'),
        labels: ['Сургууль', 'Сургуулийн албан ёсны нэр', 'Жагсаалтад нэмэх', 'Батлагдсан', 'Хүлээгдэж буй'],
        body: l('Зөвхөн Дархан-Уулын ерөнхий боловсролын сургуулийг албан ёсны нэрээр нэмнэ. Нэг сургуулиас 8 хүртэл сурагч; 100 суудалд дор хаяж 13 сургууль.', 'Add only Darkhan-Uul general-education schools by official name. Up to 8 students per school; 100 seats need at least 13 schools.'),
        expect: l('Сургууль бүрийн «Батлагдсан» (3/8) ба «Хүлээгдэж буй». Хоосон бол «Жагсаалт хоосон. Хоосон үед бүртгэл нээгдэхгүй.»', '«Батлагдсан» (e.g. 3/8) and «Хүлээгдэж буй» per school. An empty list keeps registration closed.'),
      },
      {
        title: l('Хүсэлтийг хянаж эрх батлах', 'Review requests and admit'),
        where: l('«Хүсэлт»', '«Хүсэлт»'),
        labels: ['Хүсэлт', 'Хүсэлтийн дугаар, нэр, сургууль', '18 нас хүрээгүй ЕБС-ийн сурагч мөн, асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл болон оролцох эрхийг сургуулиар дамжуулж шалгасан', 'Оролцох эрх батлах', 'Татгалзах, эрх цуцлах'],
        body: l('Нас, сургуулийн квот, асран хамгаалагчийн зөвшөөрлийг сургуулиар шалгасны дараа тэмдэглэгээг хийж «Оролцох эрх батлах»-ыг дарна. Менторын хүсэлт «Ментор · n/20» хэсэгт.', 'After checking age, the school quota and guardian consent through the school, tick the box and press «Оролцох эрх батлах». Mentor requests sit under «Ментор · n/20».'),
        expect: l('Мөрийн төлөв «Оролцох эрх баталгаажсан» болно.', 'The row state becomes «Оролцох эрх баталгаажсан».'),
      },
      {
        title: l('Менторын автомат хуваарилалт', 'Automatic mentor allocation'),
        where: l('«Баг, ментор» · «Менторын хамрах хүрээ»', '«Баг, ментор» · «Менторын хамрах хүрээ»'),
        labels: ['Баг, ментор', 'Менторын хамрах хүрээ', 'Автомат хуваарилалт урьдчилан харах', 'Төлөвлөгөөг хэрэгжүүлэх', 'Автомат руу буцаах', 'Ментор', 'Хуваарилах'],
        body: l('«Автомат хуваарилалт урьдчилан харах» нь чиглэл, ур чадвар, хэрэгцээгээр менторыг санал болгоно (ментор бүр ≤ 2 баг). Шалгаад «Төлөвлөгөөг хэрэгжүүлэх». Гараар хийсэн хуваарилалт хэвээр үлдэнэ; гараар солихдоо «Ментор» жагсаалтаас сонгож «Хуваарилах».', '«Автомат хуваарилалт урьдчилан харах» proposes mentors by category, skills and needs (≤ 2 teams each). Review, then «Төлөвлөгөөг хэрэгжүүлэх». Manual assignments are kept; to override pick from «Ментор» and press «Хуваарилах».'),
        expect: l('«Төлөвлөгөөг хэрэгжүүллээ. Гараар хийсэн хуваарилалт хэвээр.» Ментор дутвал «Ментор хүрэлцээгүй: …».', '«Төлөвлөгөөг хэрэгжүүллээ. Гараар хийсэн хуваарилалт хэвээр.» Shortages show «Ментор хүрэлцээгүй: …».'),
      },
      {
        title: l('Баг санал болгох, сувгийг хянах', 'Suggest teams and moderate channels'),
        where: l('«Баг, ментор» · «Санал болгох баг» · «Сувгийн мэдэгдэл»', '«Баг, ментор» · suggestions · reports'),
        labels: ['Санал болгох баг', 'Баг санал болгох', 'Санал буцаах', 'Сувгийн мэдэгдэл', 'Зурвас нуух', 'Мэдэгдэл хаах', 'Зохиогчийг 1 цаг хаах'],
        body: l('Баг хайж буй (өөрөө зөвшөөрсөн) 2–4 сурагчийг сонгож баг санал болгоно — бүх гишүүн зөвшөөрвөл л баг бүрдэнэ. Багийн сувагт мэдээлсэн зурвасыг нууж, мэдэгдлийг хаана.', 'Pick 2–4 students who opted in to search and suggest a team — it forms only if every member agrees. Hide reported channel messages and close reports.'),
        expect: l('«Санал илгээлээ. Бүх гишүүн зөвшөөрвөл баг бүрдэнэ.»', '«Санал илгээлээ. Бүх гишүүн зөвшөөрвөл баг бүрдэнэ.»'),
      },
      {
        title: l('Тоног төхөөрөмж, 3D цаг, материал', 'Equipment, 3D slots and materials'),
        where: l('«Тоног төхөөрөмж»', '«Тоног төхөөрөмж»'),
        labels: ['Нөөц', 'Шинэ төхөөрөмж, иж бүрдэл нэмэх', 'Захиалгын дараалал', 'Олгох', 'Буцааж авсан', '3D хэвлэлтийн цаг', 'Цаг нэмэх', 'Материалын мэдүүлэг', 'Хянасан'],
        body: l('Arduino, иж бүрдлийн нөөцийг нэмнэ. Захиалсныг гардуулахдаа «Олгох», буцаахад «Буцааж авсан». 3D хэвлэлтийн цагийг Улаанбаатарын цагаар нэмнэ. Инженерчлэлийн багийн материалын мэдүүлгийг хянаж «Хянасан» тэмдэглэнэ.', 'Add Arduino and kit stock. Mark handovers with «Олгох» and returns with «Буцааж авсан». Add 3D printer slots in Ulaanbaatar time. Review engineering material declarations and mark «Хянасан».'),
        expect: l('«Үлдэгдэл n / нийт · Захиалсан · Олгосон» бодит цагаар.', 'Live «Үлдэгдэл n / total · Захиалсан · Олгосон».'),
      },
      {
        title: l('Үе шатыг дарааллаар удирдах', 'Move through phases in order'),
        where: l('«Ажлын жагсаалт» · «Арга хэмжээ»', '«Ажлын жагсаалт» · «Арга хэмжээ»'),
        labels: ['Арга хэмжээ', 'Бүртгэл хаах', 'Эхлүүлэх', 'Төсөл хүлээн авах', 'Төсөл, төхөөрөмжийн захиалга хаах', 'Дуусгах', 'Самбарын мэдээ'],
        body: l('Нийтлэгдсэн хөтөлбөрийн дагуу «Эхлүүлэх» (ирц нээгдэнэ), «Төсөл хүлээн авах», «Төсөл, төхөөрөмжийн захиалга хаах» товчийг дарааллаар ашиглана. Товч бүр баталгаажуулах асуулт гаргана. «Самбарын мэдээ»-гээр нийтэд мэдэгдэл гаргана.', 'Use «Эхлүүлэх» (opens check-in), «Төсөл хүлээн авах» and «Төсөл, төхөөрөмжийн захиалга хаах» in order at the times in the published programme. Each button asks for confirmation. Use «Самбарын мэдээ» for public notices.'),
        expect: l('Жишээ нь «Арга хэмжээг эхлүүлэх үү?» гэсэн асуулт.', 'For example «Арга хэмжээг эхлүүлэх үү?»'),
      },
      {
        title: l('EXPO лангуу ба чиглэл солих хүсэлт', 'EXPO booths and category changes'),
        where: l('«EXPO лангуу»', '«EXPO лангуу»'),
        labels: ['EXPO лангуу', 'Хэвлэх', 'Чиглэл солих хүсэлт', 'Зөвшөөрөх', 'Татгалзах'],
        body: l('Лангууны дугаарыг баг анх илгээхэд дарааллаар нэг удаа олгоно. Жагсаалтыг «Хэвлэх»-ээр хэвлэж ширээнд байрлуулна. Чиглэл солих хүсэлтийг хугацаанаас өмнө, нэг удаа зөвшөөрнө.', 'Booth IDs are assigned once, in order, on first submission. «Хэвлэх» prints the list for table signs. Approve a category change once, before the deadline.'),
        expect: l('«Лангуу · Баг · Төсөл · Чиглэл · Илгээсэн» хүснэгт.', 'A «Лангуу · Баг · Төсөл · Чиглэл · Илгээсэн» table.'),
      },
      {
        title: l('Шүүлтийн үе, автомат маршрут', 'Judging rounds and automatic routes'),
        where: l('«Шүүлт»', '«Шүүлт»'),
        labels: ['Шүүлтийн үе үүсгэх', 'Шат', 'EXPO · лангуугаар үнэлэх', 'Үүсгэх', 'Шүүлт нээх', 'Автомат маршрут · шүүгч хуваарилах', 'Маршрут урьдчилан харах', 'Төлөвлөгөөг батлах'],
        body: l('EXPO эсвэл Финал үе үүсгэнэ (жин 20/25/15/25/15). Автомат маршрут төсөл бүрд 3+ шүүгчийг лангууны дарааллаар, ачааллыг тэнцүүлж, зөрчилтэй (баг, ментор, сургууль, бүртгэсэн зөрчил) шүүгчийг хасаж санал болгоно. Шалгаад «Төлөвлөгөөг батлах», дараа нь «Шүүлт нээх».', 'Create an EXPO or Final round (weights 20/25/15/25/15). The automatic route gives each project 3+ judges in booth order, balances load and skips conflicts (team, mentor, school, recorded). Review, «Төлөвлөгөөг батлах», then «Шүүлт нээх».'),
        expect: l('«Томилгоо хадгалагдлаа.» Шүүгч дутвал «… шүүгч дутуу (зөрчилгүй чөлөөт шүүгч алга).»', '«Томилгоо хадгалагдлаа.» Shortfalls show «… шүүгч дутуу».'),
      },
      {
        title: l('Явц, зөрчил, тэнцээ', 'Progress, conflicts and ties'),
        where: l('«Шүүлт» · «Шүүлтийн явц»', '«Шүүлт» · «Шүүлтийн явц»'),
        labels: ['Шүүлтийн явц', 'Үнэлгээг хасах', 'Засвар нээх', 'Зөрчил бүртгэх', 'Шүүгчийн харьяа сургууль (нууц)', 'Урьдчилсан эрэмбэ', 'Шийдвэр бүртгэх'],
        body: l('Ноорог, дутуу үнэлгээ тэг гэж тооцогдохгүй — батлуулах эсвэл шалтгаантай хасна. Зөрчлийг бүртгэж нөөц шүүгч томилно. «Урьдчилсан эрэмбэ» зөвхөн ажилтанд: дундаж → сурагчийн оролцоо → ажиллагаа; дахин тэнцвэл хараат бус шүүгчдийн үндэслэлтэй шийдвэрийг бүртгэнэ.', 'Drafts and incomplete scores never count as zero — get them confirmed or exclude them with a reason. Record conflicts and add reserve judges. «Урьдчилсан эрэмбэ» is staff-only: mean → student contribution → functionality; a remaining tie needs a recorded reasoned decision by independent judges.'),
        expect: l('«Шийдэх тэнцээ» 0 болсны дараа админ дүн нийтэлнэ.', 'Once «Шийдэх тэнцээ» is 0 an admin can publish.'),
      },
      {
        title: l('Түншийн лого, мэдээ', 'Partner logos and briefings'),
        where: l('«Түншүүд» · «Түншийн мэдээ»', '«Түншүүд» · «Түншийн мэдээ»'),
        labels: ['Хянах', 'Батлах, нийтлэх', 'Татгалзах', 'Татгалзсан шалтгаан (түншид харагдана)', 'Нийтлэлээс хасах', 'Түншүүдэд зориулсан мэдээ', 'Мэдээ нийтлэх'],
        body: l('Түншийн илгээсэн логог шалгаж «Батлах, нийтлэх» эсвэл шалтгаантай татгалзана; дарааллыг ↑/↓-ээр тогтооно. Түншүүдэд хувийн мэдээлэлгүй мэдээ нийтэлнэ.', 'Check partner logos and «Батлах, нийтлэх» or reject with a reason; order them with ↑/↓. Publish partner briefings without personal data.'),
        expect: l('«Батлагдлаа. Нүүр хуудсанд харагдана.»', '«Батлагдлаа. Нүүр хуудсанд харагдана.»'),
      },
      {
        title: l('Подволкны хэмжээ, энгэрийн үнэмлэх', 'T-shirt sizes and badges'),
        where: l('«Подволк, энгэрийн үнэмлэх»', '«Подволк, энгэрийн үнэмлэх»'),
        labels: ['Подволк, энгэрийн үнэмлэх', 'Хэмжээ дутуу', 'Энгэрийн үнэмлэх'],
        body: l('Бүртгэлд цуглуулсан подволкны хэмжээний нийт тоо, энгэрийн үнэмлэх хэвлэх нэрсийг харна. Хэмжээ оруулаагүй хүний тоо «Хэмжээ дутуу»-д.', 'See T-shirt size totals collected at registration and the names to print on badges. Missing sizes are counted under «Хэмжээ дутуу».'),
        expect: l('«Подволк · n хүн» ба хэмжээ тус бүрийн тоо.', '«Подволк · n хүн» with a count per size.'),
      },
    ],
    pitfalls: [
      { title: l('Насанд хүрсэн Builder', 'Adult builder'), body: l('«18 нас хүрсэн гэж бөглөсөн. Builder-ээр батлах боломжгүй; менторын хүсэлт гаргахыг зөвлөнө.» гэж гарч, батлах товч харагдахгүй.', 'Such a request has no admit button and suggests a mentor application.') },
      { title: l('Сургуулийн 9 дэх сурагч', '9th student from a school'), body: l('Нэг сургуулиас 8 сурагч батлагдсан бол дараагийнх нь хүлээлгийн жагсаалтад орно.', 'With 8 admitted from one school, the next goes to the waitlist.') },
      { title: l('Ментор 2 багтай', 'Mentor already has two teams'), body: l('Гурав дахь багийг хүлээн авахгүй. Автомат төлөвлөгөө ч хэтрүүлэхгүй.', 'A third assignment is refused; the automatic plan never exceeds two either.') },
      { title: l('Зөвшөөрөлгүй баг', 'Teams without consent'), body: l('Сурагчдыг багт шууд оруулахгүй — зөвхөн санал болгоно, гишүүн бүр зөвшөөрнө.', 'Never place students directly — suggest, and every member consents.') },
      { title: l('Үзэгчийн санал', 'Audience votes'), body: l('Үзэгчдийн санал албан ёсны оноонд хэзээ ч орохгүй.', 'Audience votes never enter official scores.') },
      { title: l('Гомдол', 'Complaints'), body: l('Дүн гарснаас хойш 24 цагийн дотор ирсэн гомдлыг хараат бус хянагч 3 ажлын өдөрт шийдвэрлэнэ.', 'Complaints filed within 24 hours of results are decided by an independent reviewer within 3 working days.') },
    ],
    example: {
      space: 'Зохион байгуулагч',
      heading: 'Баг, ментор',
      status: { tone: 'info', text: 'Баг 18/40 · Ментор 12/20 · Менторгүй 2' },
      rows: [
        { label: l('Төлөвлөгөө', 'Plan'), value: 'Өөрчлөлт 4 · Гараар тогтоосон 3' },
        { label: l('Туршилт-07', 'Туршилт-07'), value: '→ Жишээ Ментор (шинэ) · чиглэл таарсан' },
        { label: l('Туршилт-11', 'Туршилт-11'), value: '→ Жишээ Ментор 2 (хэвээр)' },
      ],
      actions: ['Автомат хуваарилалт урьдчилан харах', 'Төлөвлөгөөг хэрэгжүүлэх'],
    },
  },
  {
    slug: 'admin',
    index: '08',
    group: 'staff',
    title: l('Админ эрх удирдах', 'Manage roles as an admin'),
    short: l('Ажилтныг урилгад зөвшөөрөх, урилгын код үүсгэх, ирц ба түншийн эрх олгох, цуцлах, баталгаажсан дүнг нийтлэх.', 'Approve staff for invitations, create invitation codes, grant and revoke check-in and partner roles, and publish confirmed results.'),
    audience: l('Эрхийн удирдлагатай админ. Админ эвентийн үйл ажиллагаа (хүсэлт, баг, ирц, шүүлт) явуулахгүй — тэдгээрийг зохион байгуулагч хийнэ.', 'Admins with role management. Admins do not run event operations (requests, teams, check-in, judging) — organizers do.'),
    staff: true,
    start: '/event?role=admin',
    prerequisites: [
      l('Имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай, эрх удирдах зөвшөөрөлтэй данс.', 'An account with verified email, two-step verification and role-management permission.'),
      l('Эрх олгох хүн бүрийг зохион байгуулагч урьдчилан шалгасан байх (нас, хамгааллын нөхцөл).', 'Organizers have checked every person beforehand (age, safeguarding).'),
    ],
    steps: [
      {
        title: l('«Эрхийн удирдлага»-г нээх', 'Open «Эрхийн удирдлага»'),
        where: l('/event · «Ажлын хэсгээ сонгоно уу»', '/event · workspace list'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Эрхийн удирдлага', 'Хэрэглэгчийн эрх'],
        body: l('Нэвтэрч жагсаалтаас «Эрхийн удирдлага»-г сонгоно.', 'Sign in and pick «Эрхийн удирдлага».'),
        expect: l('«Хэрэглэгчийн эрх», «Дүн нийтлэх» гэсэн хоёр цэс.', 'Two menu items: «Хэрэглэгчийн эрх» and «Дүн нийтлэх».'),
      },
      {
        title: l('Хэрэглэгч хайх', 'Find an account'),
        where: l('«Хэрэглэгчийн эрх»', '«Хэрэглэгчийн эрх»'),
        labels: ['Эрх шалгах · Нэр эсвэл хэрэглэгчийн дугаар'],
        body: l('Нэр эсвэл хэрэглэгчийн дугаарын эхний хэсгээр хайж, тухайн мөрийг нээнэ.', 'Search by name or the start of the account number and open the row.'),
        expect: l('Мөр бүрд одоогийн эрх ба эрх тус бүрийн товч.', 'Each row shows current roles and one button per role.'),
      },
      {
        title: l('Ментор, шүүгч, зохион байгуулагчийг урилгад зөвшөөрөх', 'Approve mentors, judges and organizers for invitation'),
        where: l('Хэрэглэгчийн мөр', 'Account row'),
        labels: ['Ментор · Урилгад зөвшөөрөх', 'Шүүгч · Урилгад зөвшөөрөх', 'Зохион байгуулагч · Урилгад зөвшөөрөх', 'Урилгаас хасах'],
        body: l('Шалгагдсан, имэйлээ баталгаажуулсан хүнийг тухайн эрхийн урилгад зөвшөөрнө. Эрх нь хүн урилгаа хүлээн авсны дараа л нээгдэнэ.', 'Approve a checked, email-verified person for that role’s invitation. The role opens only once they accept the invitation.'),
        expect: l('Товч «… · Урилгаас хасах» болж солигдоно.', 'The button changes to «… · Урилгаас хасах».'),
      },
      {
        title: l('Урилгын код үүсгэх', 'Create an invitation code'),
        where: l('«Ажилтны урилга»', '«Ажилтны урилга»'),
        labels: ['Ажилтны урилга', 'Эрх', 'Код үүсгэх', 'Холбоос хуулах', 'Код цуцлах'],
        body: l('Эрхээ сонгож «Код үүсгэх»-ийг дарна. Кодыг зөвхөн зөвшөөрсөн хүнд аюулгүй сувгаар дамжуулна. Шинэ код үүсгэхэд өмнөх нь хүчингүй болно.', 'Pick the role and press «Код үүсгэх». Share the code only with approved people over a safe channel. A new code invalidates the previous one.'),
        expect: l('«Код 24 цаг хүчинтэй. Зөвхөн зөвшөөрсөн хүмүүст дамжуулна уу.»', '«Код 24 цаг хүчинтэй. Зөвхөн зөвшөөрсөн хүмүүст дамжуулна уу.»'),
      },
      {
        title: l('Ирц ба түншийн эрх олгох, цуцлах', 'Grant or revoke check-in and partner roles'),
        where: l('Хэрэглэгчийн мөр', 'Account row'),
        labels: ['Ирц · Олгох', 'Түнш · Олгох', 'Ирц · Цуцлах', 'Түнш · Цуцлах'],
        body: l('Ирцийн ажилтан, түншид эрхийг шууд олгоно. Эрх цуцлахад тухайн хүний идэвхтэй нэвтрэлт дуусна. Хүүхэд, сурагчид ажилтны эрх олгохгүй.', 'Grant check-in staff and partners their role directly. Revoking ends that person’s active sessions. Never give staff roles to students.'),
        expect: l('Баталгаажуулах асуулт гарч, хадгалсны дараа «Хадгаллаа.»', 'A confirmation prompt, then «Хадгаллаа.»'),
      },
      {
        title: l('Баталгаажсан дүнг нийтлэх', 'Publish confirmed results'),
        where: l('«Дүн нийтлэх»', '«Дүн нийтлэх»'),
        labels: ['Дүн нийтлэх', 'Бүх багийн нэр, төслийг нийтлэх зөвшөөрлийг тусад нь шалгасан. Дүн эцсийнх.', 'Дүн харуулах', 'Тайзны дэлгэц'],
        body: l('Зохион байгуулагч бүх төсөлд 3+ батлагдсан үнэлгээ бүрдүүлж, тэнцээг шийдсэний дараа урьдчилсан эрэмбийг шалгаад нийтэлнэ. EXPO шатанд зөвхөн финалчид, финалд шагнал автоматаар тооцогдоно; нэг баг хоёр мөнгөн шагнал авахгүй.', 'Publish only after organizers have 3+ confirmed scores per project and ties resolved; check the preliminary ranking first. The EXPO stage shows finalists only; the final computes awards automatically, one cash prize per team.'),
        expect: l('«Дүн харуулах» ба /stage/leaderboard «Тайзны дэлгэц» холбоос гарна.', '«Дүн харуулах» and the «Тайзны дэлгэц» (/stage/leaderboard) links appear.'),
      },
    ],
    pitfalls: [
      { title: l('Үндсэн эзэмшигч', 'Primary owner'), body: l('Үндсэн эзэмшигчийн эрхийг хасах, түдгэлзүүлэх боломжгүй.', 'The primary owner cannot be removed or suspended.') },
      { title: l('Урилгын код задарсан', 'Invitation code leaked'), body: l('«Код цуцлах»-ыг дарна. Өмнө олгосон эрх хэвээр үлдэх тул мөр бүрийг шалгана.', 'Press «Код цуцлах». Already granted roles remain, so review each row.') },
      { title: l('Хоёр алхамт баталгаажуулалтгүй', 'No two-step verification'), body: l('Ажилтны эрх хоёр алхамт баталгаажуулалттай нэвтрэлтээр л нээгдэнэ.', 'Staff roles open only in a session with two-step verification.') },
      { title: l('Админ үйл ажиллагаа явуулахгүй', 'Admins do not run operations'), body: l('Хүсэлт батлах, баг, ирц, шүүлтийн ажлыг зохион байгуулагч хийнэ. Админ эрхтэй данс MCP ажилтны холболтыг зөвшөөрөхгүй.', 'Requests, teams, check-in and judging are organizer work. Admin-only accounts cannot authorise staff MCP connections.') },
      { title: l('Дүнг эрт нийтлэх', 'Publishing too early'), body: l('Дүн эцсийнх. Нийтлэх зөвшөөрөл, гурван хүчинтэй үнэлгээ, тэнцээний шийдвэрийг заавал шалгана.', 'Results are final. Always check publication consent, three valid scores and tie decisions.') },
    ],
    example: {
      space: 'Эрхийн удирдлага',
      heading: 'Хэрэглэгчийн эрх',
      status: { tone: 'pending', text: 'Жишээ Ажилтан · 3f2a9c1b' },
      rows: [
        { label: l('Одоогийн эрх', 'Current roles'), value: 'Ирц' },
        { label: l('Урилга', 'Invitation'), value: 'Шүүгч · хүлээгдэж байна' },
      ],
      actions: ['Шүүгч · Урилгад зөвшөөрөх', 'Ирц · Цуцлах', 'Түнш · Олгох'],
    },
  },
  {
    slug: 'sponsor',
    index: '09',
    group: 'staff',
    title: l('Түнш лого илгээж, мэдээ авах', 'Partners: logos and briefings'),
    short: l('Түнш нэгтгэсэн тоо, мэдээ үзэж, логогоо илгээн зохион байгуулагчаар батлуулах.', 'Partners view aggregate numbers and briefings and submit a logo for organizer approval.'),
    audience: l('Админаас «Түнш» эрх авсан байгууллагын төлөөлөгч. Түншлэл баталгаажсан гэж урьдчилан зарлахгүй.', 'Partner representatives granted the «Түнш» role by an admin. A partnership is never announced before it is confirmed.'),
    staff: true,
    start: '/event?role=sponsor',
    prerequisites: [
      l('Имэйл баталгаажсан, хоёр алхамт баталгаажуулалттай данс ба «Түнш» эрх.', 'An account with verified email, two-step verification and the «Түнш» role.'),
      l('PNG, WebP эсвэл SVG лого, 512 КБ хүртэл, тал бүр 16–2048 пиксел.', 'A PNG, WebP or SVG logo up to 512 KB, 16–2048 pixels per side.'),
    ],
    steps: [
      {
        title: l('«Түнш» ажлын хэсгийг нээх', 'Open the «Түнш» workspace'),
        where: l('/event · «Ажлын хэсгээ сонгоно уу»', '/event · workspace list'),
        labels: ['Ажлын хэсгээ сонгоно уу', 'Түнш', 'Түншийн мэдээ'],
        body: l('Нэвтэрч жагсаалтаас «Түнш»-ийг сонгоно.', 'Sign in and pick «Түнш».'),
        expect: l('«Түншийн мэдээ» нээгдэнэ.', '«Түншийн мэдээ» opens.'),
      },
      {
        title: l('Нэгтгэсэн тоо, мэдээ унших', 'Read aggregate numbers and briefings'),
        where: l('«Түншийн мэдээ»', '«Түншийн мэдээ»'),
        labels: ['Батлагдсан оролцогч', 'Баг', 'Сургууль', 'EXPO лангуу'],
        body: l('Зөвхөн нийт тоо, зохион байгуулагчийн нийтэлсэн мэдээ харагдана. Хүүхдийн нэр, сургууль, холбоо барих мэдээлэл харуулахгүй.', 'Only totals and organizer briefings are shown — never children’s names, schools or contacts.'),
        expect: l('Мэдээ байхгүй бол «Нийтэлсэн мэдээ алга.»', 'Without briefings: «Нийтэлсэн мэдээ алга.»'),
      },
      {
        title: l('Мэдээг имэйлээр авах', 'Get briefings by email'),
        where: l('«Миний мэдээлэл»', '«Миний мэдээлэл»'),
        labels: ['Миний мэдээлэл', 'Түншийн мэдээг имэйлээр авахыг зөвшөөрч байна', 'Хадгалах'],
        body: l('Сонголтыг тэмдэглээд хадгална. Хүссэн үедээ болиулна.', 'Tick the option and save. Turn it off any time.'),
        expect: l('«Хадгаллаа.»', '«Хадгаллаа.»'),
      },
      {
        title: l('Лого илгээх', 'Submit your logo'),
        where: l('«Манай лого»', '«Манай лого»'),
        labels: ['Манай лого', 'Лого · PNG, WebP эсвэл SVG · 512 КБ хүртэл · тал бүр 16–2048 пиксел', 'Байгууллагын нэр (лого доор харагдах тайлбар)', 'Лого илгээх'],
        body: l('Файлаа сонгож, лого доор харагдах байгууллагын нэрийг бичээд илгээнэ. SVG-г аюулгүй байдлын үүднээс PNG болгон хувиргана.', 'Choose the file, enter the organisation name shown under the logo and submit. SVGs are converted to PNG for safety.'),
        expect: l('«Лого орлоо. Зохион байгуулагч шалгаж баталсны дараа нүүр хуудсанд харагдана.»', '«Лого орлоо. Зохион байгуулагч шалгаж баталсны дараа нүүр хуудсанд харагдана.»'),
      },
      {
        title: l('Батлагдсан эсэхийг шалгах', 'Check approval'),
        where: l('«Манай лого» · жагсаалт', '«Манай лого» · list'),
        labels: ['Хянагдаж байна', 'Батлагдсан · нийтэд харагдана', 'Татгалзсан', 'Шалтгаан'],
        body: l('Зохион байгуулагч баталбал лого нүүр хуудасны «Батлагдсан түншүүд» хэсэгт харагдана. Татгалзсан бол шалтгааныг уншаад шинэ файл илгээнэ.', 'Once approved the logo appears in «Батлагдсан түншүүд» on the home page. If rejected, read the reason and send a new file.'),
        expect: l('Хянагдаж буй лого нийтэд харагдахгүй.', 'Logos under review are never public.'),
      },
    ],
    pitfalls: [
      { title: l('Файл хэт том', 'File too large'), body: l('«Файл 512 КБ-аас бага байх ёстой.»', '«Файл 512 КБ-аас бага байх ёстой.»') },
      { title: l('Зөвшөөрөгдөөгүй формат', 'Unsupported format'), body: l('«Зөвхөн PNG, WebP эсвэл SVG файл.» Скрипт, гадаад холбоос, суулгасан зурагтай SVG хүлээн авахгүй.', '«Зөвхөн PNG, WebP эсвэл SVG файл.» SVGs with scripts, external links or embedded images are refused.') },
      { title: l('Хүүхдийн мэдээлэл', 'Children’s data'), body: l('Түншид хүүхдийн мэдээллийг зөвшөөрөлгүйгээр хэзээ ч өгөхгүй.', 'Children’s data is never shared with partners without consent.') },
      { title: l('Шүүлтэд нөлөөлөх', 'Influencing judging'), body: l('Түнш шүүлт, шагналд нөлөөлөхгүй. Оюуны өмч сурагчдад үлдэнэ.', 'Partners never influence judging or awards. IP stays with the students.') },
    ],
    example: {
      space: 'Түнш',
      heading: 'Түншийн мэдээ',
      status: { tone: 'pending', text: 'Жишээ байгууллага · Хянагдаж байна' },
      rows: [
        { label: l('Батлагдсан оролцогч', 'Admitted'), value: '84' },
        { label: l('Баг', 'Teams'), value: '34' },
        { label: l('Сургууль', 'Schools'), value: '19' },
        { label: l('EXPO лангуу', 'Booths'), value: '0' },
      ],
      actions: ['Лого илгээх'],
    },
  },
  {
    slug: 'mcp',
    index: '10',
    group: 'staff',
    title: l('HTD MCP холболтыг ашиглах', 'Use the HTD MCP connection'),
    short: l('AI туслахаас нийтийн мэдээллийг асуух; зохион байгуулагч OAuth-аар Claude, ChatGPT-ээс ажилтны нэгтгэсэн тоог унших.', 'Ask an AI assistant for public facts; organizers connect Claude or ChatGPT over OAuth for staff aggregates.'),
    audience: l(
      'Хөгжүүлэгч, зохион байгуулагч, AI туслахаар мэдээлэл шалгах хүн. Нийтийн 5 хэрэгслийг хэн ч, ажилтны 2 хэрэгслийг зөвхөн эрхтэй зохион байгуулагч ашиглана.',
      'Developers, organizers and anyone checking facts through an AI assistant. The five public tools are for everyone; the two staff tools for authorised organizers only.',
    ),
    staff: true,
    start: '/api/mcp',
    prerequisites: [
      l('MCP клиент: Claude (custom connector), Claude Code, ChatGPT (developer mode) эсвэл MCP Inspector.', 'An MCP client: Claude (custom connector), Claude Code, ChatGPT (developer mode) or MCP Inspector.'),
      l('Нийтийн хаяг /api/mcp (нэвтрэлтгүй), ажилтны хаяг /api/mcp/staff (OAuth). Cloud клиентэд нийтэд нээлттэй HTTPS хаяг хэрэгтэй.', 'Public endpoint /api/mcp (no auth); staff endpoint /api/mcp/staff (OAuth). Cloud clients need a public HTTPS deployment.'),
      l('Ажилтны хэрэгсэлд: зохион байгуулагч эрхтэй, имэйл баталгаажсан, тухайн нэвтрэлтэд TOTP шалгуулсан данс. Зөвхөн админ эрхтэй данс хамаарахгүй.', 'For staff tools: an organizer account with verified email and a TOTP-verified session. Admin-only accounts do not qualify.'),
    ],
    steps: [
      {
        title: l('Хоёр хаягийг ялгах', 'Know the two endpoints'),
        where: l('/api/mcp · /api/mcp/staff', '/api/mcp · /api/mcp/staff'),
        labels: [],
        code: ['https://<сайтын-хаяг>/api/mcp', 'https://<сайтын-хаяг>/api/mcp/staff'],
        body: l('Хоёулаа Streamable HTTP (POST), зөвхөн уншдаг 7 хэрэгсэлтэй: өөрчлөх, устгах, SQL ажиллуулах хэрэгсэл байхгүй. /api/mcp нэвтрэлтгүй, нийтийн 5 хэрэгсэл ажиллана. /api/mcp/staff хүсэлт бүрд OAuth access token (эсвэл хувийн htdmcp_ токен) шаардаж, 7 хэрэгслийг бүгдийг нээнэ.', 'Both are Streamable HTTP (POST) with the same seven read-only tools — none change, delete or run SQL. /api/mcp needs no sign-in and serves the five public tools. /api/mcp/staff needs an OAuth access token (or a personal htdmcp_ token) on every request and opens all seven.'),
        expect: l('Хөтчөөр нээвэл MCP хариу биш, алдаа харагдана — энэ хэвийн. /api/mcp/staff токенгүй бол 401.', 'Opening them in a browser shows an error — expected. /api/mcp/staff without a token returns 401.'),
      },
      {
        title: l('Нийтийн хэрэгслийг шалгах', 'Try the public tools'),
        where: l('MCP Inspector · /api/mcp', 'MCP Inspector · /api/mcp'),
        labels: [],
        code: ['npx @modelcontextprotocol/inspector', 'get_event_info', 'get_registration_guide', 'get_schedule', 'get_rules', 'get_capacity_summary'],
        body: l('Inspector-т Transport: Streamable HTTP, URL: нийтийн хаяг. Connect → Tools → List Tools. get_event_info — тогтмол баримт ба бүртгэлийн бодит төлөв; get_schedule — зөвхөн нийтэлсэн хөтөлбөр; get_rules — дүрмийн төсөл; get_capacity_summary — зөвхөн нэгтгэсэн тоо.', 'In Inspector set Transport to Streamable HTTP and the URL to the public endpoint, then Connect → Tools → List Tools. get_event_info gives fixed facts and the live registration status; get_schedule the published programme only; get_rules the draft rules; get_capacity_summary aggregates only.'),
        expect: l('Долоон хэрэгсэл жагсана. Тавыг нь нэвтрэхгүйгээр ашиглаж болно. Ажилтны хоёр хэрэгсэлд тусдаа зөвшөөрөл хэрэгтэй. get_event_info нь бүртгэл хаалттай бол «closed», төлөвийг шалгах боломжгүй бол «unknown» гэж буцаана.', 'Seven tools are listed. Five can be used without sign-in; the two staff tools require separate authorization. get_event_info returns “closed” when registration is closed, or “unknown” when the status cannot be checked.'),
      },
      {
        title: l('Холболтын хаягаа хуулах (зохион байгуулагч)', 'Copy the endpoints (organizer)'),
        where: l('«Зохион байгуулагч» · «AI холболт (MCP)»', '«Зохион байгуулагч» · «AI холболт (MCP)»'),
        labels: ['AI холболт (MCP)', 'AI програм холбох', 'Нийтийн хаяг', 'Ажилтны хаяг (OAuth)', 'Хуулах'],
        body: l('Хоёр алхамт баталгаажуулалттай зохион байгуулагчийн дансаар «AI холболт (MCP)»-ийг нээнэ. Portal горимд эхлээд зохион байгуулагчийн хаяг дээр нэвтэрнэ. «Ажилтны хаяг (OAuth)»-ыг «Хуулах»-аар хуулна.', 'Open «AI холболт (MCP)» with a two-step-protected organizer account (in portal mode, sign in on the organizer host first). Copy «Ажилтны хаяг (OAuth)» with «Хуулах».'),
        expect: l('«Хууллаа».', '«Хууллаа».'),
      },
      {
        title: l('Claude-д OAuth-аар холбох', 'Connect Claude with OAuth'),
        where: l('Claude · Settings → Connectors · Claude Code', 'Claude · Settings → Connectors · Claude Code'),
        labels: ['AI холболт зөвшөөрөх', 'Зөвшөөрөх · Allow'],
        code: ['claude mcp add --transport http htd-staff https://<сайтын-хаяг>/api/mcp/staff'],
        body: l('Claude: Settings → Connectors → Add custom connector, URL-д ажилтны хаяг, OAuth Client ID/Secret хоосон (автоматаар бүртгэнэ). Connect → энэ сайтад нэвтэрч, TOTP оруулаад «Зөвшөөрөх · Allow». Claude Code: дээрх тушаал, дараа нь /mcp → htd-staff → Authenticate.', 'Claude: Settings → Connectors → Add custom connector with the staff URL; leave OAuth Client ID/Secret empty (registered automatically). Connect → sign in here, enter TOTP and press «Зөвшөөрөх · Allow». Claude Code: run the command above, then /mcp → htd-staff → Authenticate.'),
        expect: l('Зөвшөөрлийн хуудсанд програмын нэр («self-declared»), код илгээх хаяг, scope htd.staff.read харагдана. Танихгүй бол «Татгалзах · Deny».', 'The consent page shows the client name («self-declared»), redirect host and scope htd.staff.read. If you do not recognise it, press «Татгалзах · Deny».'),
      },
      {
        title: l('ChatGPT-д OAuth-аар холбох', 'Connect ChatGPT with OAuth'),
        where: l('ChatGPT · Settings → Apps & Connectors', 'ChatGPT · Settings → Apps & Connectors'),
        labels: ['Зөвшөөрөх · Allow'],
        code: ['https://<сайтын-хаяг>/api/mcp/staff'],
        body: l('Settings → Apps & Connectors → Advanced → Developer mode асаана. Create connector → MCP server URL: ажилтны хаяг, Authentication: OAuth. Нэвтэрч, TOTP оруулаад «Зөвшөөрөх · Allow». Ажлын орчны эрхээс хамаарна.', 'Settings → Apps & Connectors → Advanced → turn on Developer mode. Create connector → MCP server URL: the staff endpoint, Authentication: OAuth. Sign in, enter TOTP and press «Зөвшөөрөх · Allow». Depends on workspace permissions.'),
        expect: l('Бүх 7 хэрэгсэл ажиллана; get_operations_summary, get_team_coverage_summary зөвхөн нэгтгэсэн тоо буцаана.', 'All seven tools work; get_operations_summary and get_team_coverage_summary return aggregate counts only.'),
      },
      {
        title: l('OAuth холболтоо удирдах', 'Manage your OAuth connections'),
        where: l('«AI холболт (MCP)» · «OAuth холболтууд»', '«AI холболт (MCP)» · «OAuth холболтууд»'),
        labels: ['OAuth холболтууд', 'Идэвхтэй · Active', 'Холболт цуцлах · Revoke connection'],
        body: l('Клиент бүрийн үүсгэсэн, сүүлд ашигласан, дуусах огноо харагдана. Access token 1 цаг, холболт 30 хоног. Эрх хасагдах эсвэл TOTP-оо дахин тохируулахад шууд зогсоно. Хэрэггүй холболтыг цуцална.', 'Each client shows created, last used and expiry dates. Access tokens last 1 hour, connections 30 days; losing your role or resetting TOTP stops them at once. Revoke unused connections.'),
        expect: l('«Холболтыг цуцаллаа.»', '«Холболтыг цуцаллаа.»'),
      },
      {
        title: l('Хувийн токен (OAuth-гүй клиентэд)', 'Personal token (clients without OAuth)'),
        where: l('«AI холболт (MCP)» · «MCP хандалтын түлхүүр»', '«AI холболт (MCP)» · «MCP хандалтын түлхүүр»'),
        labels: ['MCP хандалтын түлхүүр', 'Нэр (жишээ: Claude Code — зөөврийн компьютер)', 'Хугацаа (хоног)', 'Түлхүүр үүсгэх', 'Хуулах', 'Цуцлах · Revoke'],
        code: ['Authorization: Bearer <таны-хувийн-токен>'],
        body: l('OAuth дэмждэггүй клиентэд 1–30 хоногийн (анхдагч 7) хувийн токен үүсгэж Authorization толгой болгон нэмнэ: Inspector-т Authentication, Claude Code-д --header. Нэг хүнд идэвхтэй 5 хүртэл. Бичлэг хийж байгаа бол энэ алхмыг бичихгүй.', 'For clients without OAuth, create a personal token (1–30 days, default 7) and send it as the Authorization header: Authentication in Inspector, --header in Claude Code. Up to 5 active per person. Do not record this step on screen.'),
        expect: l('«Шинэ түлхүүр зөвхөн одоо харагдана. Хуулж аюулгүй газар хадгална уу.»', '«Шинэ түлхүүр зөвхөн одоо харагдана. Хуулж аюулгүй газар хадгална уу.»'),
      },
      {
        title: l('Токен, холболтоо хамгаалах', 'Protect tokens and connections'),
        where: l('Хаа сайгүй', 'Everywhere'),
        labels: [],
        body: l('Токенийг чат, дэлгэцийн бичлэг, код, баримт бичигт бүү оруул. Алдсан эсвэл сэжиглэвэл шууд цуцал. Хүүхдийн нэр, холбоо барих мэдээлэл, асран хамгаалагчийн өгөгдөл, төслийн агуулга, шүүгч тус бүрийн оноо MCP-ээр хэзээ ч дамжихгүй.', 'Never put tokens in chats, recordings, code or documents; revoke at once if lost. Child names, contacts, guardian data, project content and per-judge scores never pass through MCP.'),
        expect: l('Бичлэгт зөвхөн <таны-хувийн-токен> гэсэн орлуулга харагдана.', 'Recordings only ever show the <таны-хувийн-токен> placeholder.'),
      },
    ],
    pitfalls: [
      { title: l('Нэвтрэх эрх шаардлагатай', 'Authentication required'), body: l('/api/mcp дээр ажилтны хэрэгслийг токенгүй дуудвал «Нэвтрэх эрх шаардлагатай» гэж буцаана. OAuth токен зөвхөн /api/mcp/staff-д ажиллана.', 'Staff tools on /api/mcp without a token return «Нэвтрэх эрх шаардлагатай». OAuth tokens work only on /api/mcp/staff.') },
      { title: l('«Зөвшөөрөх» товч алга', 'No «Зөвшөөрөх» button'), body: l('Имэйл баталгаажаагүй, энэ нэвтрэлтэд TOTP шалгаагүй, эсвэл зохион байгуулагч эрхгүй (зөвхөн админ) бол холболт зөвшөөрөхгүй. Гараад TOTP-тойгоор дахин нэвтэрнэ.', 'Without a verified email, a TOTP-verified session or the organizer role (admin-only), you cannot authorise. Sign out and back in with TOTP.') },
      { title: l('Cloud клиент холбогдохгүй', 'Cloud client cannot connect'), body: l('Claude.ai, ChatGPT нийтэд нээлттэй HTTPS хаяг шаардана. Локал орчинд Claude Code эсвэл Inspector ашиглана.', 'Claude.ai and ChatGPT need a public HTTPS deployment. Locally use Claude Code or Inspector.') },
      { title: l('403 Inspector-т', '403 in Inspector'), body: l('Хөтчөөс шууд холбох горимд өөр origin-оос ирсэн хүсэлтийг татгалзана. Inspector-ийн анхдагч proxy горимыг ашиглана.', 'Cross-origin browser requests are refused. Use Inspector’s default proxy mode.') },
      { title: l('Токен бичлэгт орсон', 'Token visible in a recording'), body: l('Бичлэгийг нийтлэхгүй, токен эсвэл холболтыг даруй цуцална.', 'Do not publish the recording; revoke the token or connection at once.') },
    ],
    example: {
      space: 'MCP',
      heading: 'get_capacity_summary',
      status: { tone: 'neutral', text: 'Зөвхөн уншина · нэгтгэсэн тоо' },
      rows: [],
      code: `→ tools/call  get_capacity_summary
← {
    "seats":   { "total": 100, "accepted": 0,
                 "awaitingReview": 0, "waitlist": 0,
                 "remaining": 100 },
    "teams":   { "formed": 0, "limit": 40 },
    "mentors": { "seatsFilled": 0, "seatsTotal": 20 },
    "schools": { "approved": 0, "perSchoolLimit": 8 },
    "asOf": "2026-12-13T00:00:00.000Z"
  }`,
      note: l('Хариуны бүтцийн жишээ; тоонууд зохиомол. Хүний мэдээлэл хэзээ ч орохгүй.', 'Example response shape; numbers are synthetic. Personal data is never included.'),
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
