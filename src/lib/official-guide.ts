// Official HACK THE DARKHAN 2027 rules summary and participant preparation checklist. Plain data module
// (no 'use client'): safe to import from server and client components. Source: docs/official-rules-2027.md
// (the organizers' draft regulation and participation/ethics/safety rules, 2026-12-13). Both documents are
// unsigned drafts, so every screen that shows this text also shows DRAFT_NOTICE. No personal contacts here:
// the official website is the contact channel; the emergency numbers are the public national lines.
import { l, type L } from '@/lib/i18n/core';

export const DRAFT_NOTICE = l(
  'Албан ёсны удирдамж болон ёс зүй, аюулгүй ажиллагааны дүрмийн төсөл (2026-12-13). Зохион байгуулагч батлах хүртэл өөрчлөгдөж болно; өөрчлөлтийг албан ёсны сувгаар бүгдэд адил зарлана.',
  'Draft official regulation and participation, ethics and safety rules (2026-12-13). They may change until the organizers approve them; changes are announced equally through official channels.',
);

export interface GuideSection {
  id: string;
  title: L;
  items: L[];
}

/** Rules summary in the order of the regulation (§2–15). */
export const OFFICIAL_RULES: GuideSection[] = [
  {
    id: 'event',
    title: l('Арга хэмжээ', 'The event'),
    items: [
      l('2027 оны 3-р сарын 13, 07:00–22:00 (15 цаг), Дархан-Уул аймгийн ЕБС-ийн 31 дүгээр сургууль. Байрны бичгээр өгөх зөвшөөрөл хүлээгдэж байна. Хонолтгүй.', '13 March 2027, 07:00–22:00 (15 hours), General Education School No. 31, Darkhan-Uul. Written venue permission is pending. No overnight stay.'),
      l('150 сурагчийн суудал, тусдаа 20 ментор, 5 шүүгч. Нийт 40 хүртэл баг.', '150 student seats, 20 separate mentors, 5 judges. At most 40 teams.'),
    ],
  },
  {
    id: 'eligibility',
    title: l('Оролцох эрх', 'Eligibility'),
    items: [
      l('Арга хэмжээний өдөр 18 нас хүрээгүй, Дархан-Уулын ерөнхий боловсролын сургуулийн сурагч. Их, дээд сургууль, коллежийн оюутан оролцохгүй.', 'Darkhan-Uul general-education students under 18 on the event day. University and college students cannot take part.'),
      l('Нэг сургуулиас хамгийн ихдээ 8 сурагч. Квот эсвэл суудал дүүрвэл хүлээлгийн жагсаалтад орж, чөлөөлөгдсөн суудлыг дарааллаар нөхнө.', 'At most 8 students per school. When the quota or seats are full you are waitlisted; freed seats are refilled in order.'),
      l('Сургууль, нас, асран хамгаалагчийн бичгээр өгсөн зөвшөөрлийг шалгана. Зөвшөөрөл дутуу эсвэл бүртгэл батлагдаагүй бол нэвтрүүлэхгүй.', 'School, age and written guardian consent are verified. Without consent or a confirmed registration you are not admitted.'),
      l('Зохион байгуулагч, шүүгч, ментор өрсөлдөгч багийн гишүүн байж болохгүй.', 'Organizers, judges and mentors cannot be members of a competing team.'),
    ],
  },
  {
    id: 'teams',
    title: l('Баг ба зөвшөөрөл', 'Teams and consent'),
    items: [
      l('Баг 1–4 сурагчтай. Ахлагч баг үүсгэж, гишүүн бүр өөрийн бүртгэл болон багт нэгдэхийг өөрөө баталгаажуулна.', 'Teams have 1–4 students. The captain creates the team; each member confirms their own registration and joining.'),
      l('Нэг сурагч нэг баг, нэг төсөл, нэг чиглэлд. Өөр сургуулийн сурагчидтай баг болж болно; гишүүн бүр өөрийн сургуулийн квотод тооцогдоно.', 'One student = one team, one project, one category. Mixed-school teams are allowed; each member counts against their own school quota.'),
      l('Зохион байгуулагчийн санал болгосон багт бүх гишүүн зөвшөөрсний дараа л нэгдэнэ. Багийн бүрэлдэхүүнийг эхлэхэд баталгаажуулна.', 'An organizer-suggested team forms only after every member agrees. Final composition is confirmed at the start.'),
      l('Гишүүн солигдох, гарах бол зохион байгуулагчид мэдэгдэнэ.', 'Report any member change or withdrawal to the organizers.'),
    ],
  },
  {
    id: 'categories',
    title: l('Чиглэл', 'Categories'),
    items: [
      l('Дижитал технологи, хиймэл оюун ухаан · Шинэ бүтээл, инженерчлэл · Нээлттэй инноваци. Код бичих заавал биш.', 'Digital technology & AI · Invention & engineering · Open innovation. Coding is not required.'),
      l('Чиглэлээ төсөл илгээх хугацаа дуусахаас өмнө, зохион байгуулагчийн зөвшөөрлөөр зөвхөн нэг удаа сольж болно.', 'A team may change its category once, with organizer approval, before the submission deadline.'),
    ],
  },
  {
    id: 'work',
    title: l('Бэлтгэл ба өмнөх ажил', 'Preparation and prior work'),
    items: [
      l('Урьдчилан баг бүрдүүлэх, санаа сонгох, асуудал судлах, ноорог зураг, ажлын төлөвлөгөө гаргах, хэрэгсэл суулгахыг зөвшөөрнө. Үндсэн бүтээлийг 3-р сарын 13-нд хийнэ.', 'Before the day you may form a team, choose an idea, research the problem, sketch, plan and install tools. The main build happens on 13 March.'),
      l('Суурь болгон ашиглах өмнөх ажлыг (анхны төлөв, код, материал) хөгжүүлэлт эхлэхээс өмнө мэдүүлнэ. Зөвхөн шинээр хийсэн ажлыг үнэлнэ.', 'Declare prior work used as a base (initial state, code, materials) before development starts. Only new work is judged.'),
      l('Нээлттэй эх, бэлэн загвар, эд анги ашиглаж болно — эх сурвалж, лиценз, өөрсдийн өөрчлөлтөө бичнэ. AI ашиглаж болно — хэрэгсэл, зорилго, сурагчийн өөрийн ажлыг мэдүүлнэ; бусдын хувийн мэдээлэл, нууц өгөгдөл оруулахгүй.', 'Open-source libraries, templates and ready parts are allowed — record sources, licences and your changes. AI is allowed — declare the tool, purpose and your own work; never input others’ personal or secret data.'),
    ],
  },
  {
    id: 'submission',
    title: l('Төсөл илгээх', 'Submission'),
    items: [
      l('Хугацаа 16:15. Онлайн ажлын орчинд: төслийн нэр, чиглэл, асуудал ба шийдэл, ажиллах загвар эсвэл туршилтын нотолгоо, гишүүн бүрийн хувь нэмэр, менторын тусламж, өмнөх материал, AI хэрэглээ, эх сурвалж ба лиценз, цаашдын төлөвлөгөө.', 'Deadline 16:15 in the online workspace: project name, category, problem and solution, working model or test evidence, each member’s contribution, mentor help, prior material, AI use, sources and licences, future plan.'),
      l('Код бүхий төсөлд кодын холбоос эсвэл файл; биет төсөлд зураг, туршилтын тэмдэглэл, тайлбар.', 'Code projects: a source link or file. Physical projects: photos, test notes and a description.'),
      l('Хугацаа дуусахад илгээсэн хувилбар царцна. Демог хаасан жижиг техникийн засварыг зөвхөн зохион байгуулагчийн зөвшөөрлөөр бүртгэж хийнэ. Дуусаагүй төсөл ч оролцож болно.', 'At the deadline the judged version is frozen. Only minor demo-blocking fixes, recorded with organizer permission. Unfinished projects may still take part.'),
    ],
  },
  {
    id: 'expo',
    title: l('EXPO', 'EXPO'),
    items: [
      l('Баг бүр дугаартай EXPO ширээндээ (booth-12 гэх мэт лангууны дугаар) бүтээлээ үзүүлнэ. Дугаарыг анх төсөл илгээхэд олгоно.', 'Every team presents at its numbered EXPO table (a booth ID such as booth-12), assigned when the project is first submitted.'),
      l('Ширээнд багийн нэг сурагч төлөөлөгч байнга байна. Зөвхөн слайд биш, ажиллаж буй демо үзүүлнэ. Хувийн мэдээлэл, нууц код, хүүхдийн мэдээллийг хамгаална.', 'A student representative stays at the table. Show a working demo, not only slides. Keep private info, secret code and children’s data protected.'),
    ],
  },
  {
    id: 'judging',
    title: l('Шүүлт', 'Judging'),
    items: [
      l('5 шүүгч урьдчилан тогтоосон маршрутаар ширээ бүрээр явж, бие даан үнэлнэ. Эхний шатанд баг бүр дор хаяж 3 хараат бус, хүчинтэй үнэлгээ авна.', 'Five judges follow pre-assigned routes through the tables and score independently. In the first round each team gets at least three independent valid scores.'),
      l('Шалгуур (100): асуудал ба хэрэглэгчийн хэрэгцээ 20 · ажиллагаа ба туршилт 25 · шинэлэг байдал 15 · сурагчийн ойлголт ба бодит оролцоо 25 · хөгжих боломж ба танилцуулга 15. Нотолгоогүй бол 0, хэсэгчилсэн бол хувь тэнцүүлнэ.', 'Rubric (100): problem & user need 20 · functionality & testing 25 · originality 15 · student understanding & real contribution 25 · growth potential & presentation 15. No evidence = 0; partial = proportional.'),
      l('Дутуу үнэлгээг тэг гэж тооцохгүй — нөөц шүүгч нөхнө. Ашиг сонирхлын зөрчилтэй (менторласан баг, гэр бүл, санхүү, байгууллага, нэг сургууль, бусад шууд холбоо) шүүгч татгалзана.', 'Incomplete evaluations are not counted as zero — reserve judges fill gaps. A judge with a conflict (mentored team, family, financial, organisation, same school, other direct relation) recuses.'),
      l('Чиглэл бүрээс 2 хүртэл баг (нийт 6 хүртэл) финалд шалгарна. Финалд 5 минут илтгэж, 3 минут асуултад хариулна; ижил шалгуураар, дор хаяж 3 хүчинтэй үнэлгээгээр дахин үнэлнэ.', 'Up to two teams per category (six in total) reach the final: a 5-minute pitch plus 3 minutes of Q&A, re-scored on the same rubric with at least three valid scores.'),
      l('Үзэгчдийн санал албан ёсны оноонд нөлөөлөхгүй. Шат бүрт хүчинтэй онооны арифметик дунджаар эрэмбэлнэ; шагналыг финалын оноогоор олгоно.', 'Audience votes never affect official scores. Each stage ranks by the mean of valid scores; awards use final-stage scores.'),
      l('Тэнцвэл: сурагчийн бодит оролцооны оноо өндөр нь → ажиллагааны дундаж өндөр нь → хараат бус шүүгчдийн үндэслэлтэй шийдвэр.', 'Ties: higher student-contribution score → higher functionality average → a reasoned decision by independent judges.'),
    ],
  },
  {
    id: 'awards',
    title: l('Шагнал', 'Awards'),
    items: [
      l('Тэргүүн шагнал 800,000₮; чиглэл бүрд 400,000₮ (нийт 2,000,000₮). Төлөвлөгөөт — шагналын санг зарлахаас өмнө баталгаажуулна.', 'Grand prize 800,000₮; 400,000₮ per category (2,000,000₮ in total). Planned — the prize fund is confirmed before announcement.'),
      l('Нэг багт нэг л мөнгөн шагнал. Тэргүүн шагналтны чиглэлийн шагнал тухайн чиглэлийн дараагийн эрхтэй багт очно; эрхтэй баг байхгүй бол өөр чиглэлд шилжихгүй.', 'One cash prize per team. The grand winner’s category prize goes to the next eligible team in that category; with none it does not move to another category.'),
      l('Дүнг зөвхөн баталгаажсаны дараа нийтэлнэ. Шууд дүнгийн самбар: /stage/leaderboard.', 'Results are published only after confirmation. Live board: /stage/leaderboard.'),
    ],
  },
  {
    id: 'conduct',
    title: l('Ёс зүй ба аюулгүй байдал', 'Conduct and safety'),
    items: [
      l('Ялгаварлал, доромжлол, дарамт, заналхийлэл, хүчирхийлэл, бэлгийн дарамт, кибер дээрэлхэлт, өшөө авалт; зөвшөөрөлгүй зураг, бичлэг; согтууруулах ундаа, тамхи, электрон тамхи, мансууруулах бодис; зэвсэг, аюултай, шатамхай, хортой зүйл, галтай туршилтыг хориглоно.', 'Prohibited: discrimination, insults, harassment, threats, violence, sexual harassment, cyberbullying, retaliation; unauthorised photos or recordings; alcohol, tobacco, e-cigarettes, drugs; weapons, dangerous, flammable or toxic items and fire experiments.'),
      l('Хуулбарлах, хуурамч нотолгоо, шүүгчид нөлөөлөх, бусдын ажлыг гэмтээх, зөвшөөрөлгүй системд нэвтрэх, хортой код, нууц үг, хувийн мэдээлэл цуглуулахыг хориглоно.', 'Prohibited: plagiarism, fake evidence, influencing judges, sabotage, unauthorised system access, malware, collecting passwords or personal data.'),
      l('Ментор бол баталгаажсан насанд хүрэгч. Зөвхөн нээлттэй, хяналттай орчинд (багийн суваг) харилцана: хувийн уулзалт, хувийн чат, хувийн мэдээлэл цуглуулахгүй. Нэг ментор 2-оос ихгүй багт.', 'Mentors are verified adults and talk only in open, supervised settings (the team channel): no private meetings, no private chats, no collection of personal data. A mentor has at most two teams.'),
      l('Инженерчлэлийн багууд эд анги, материал, багажийн жагсаалтаа урьдчилан мэдүүлнэ. Гагнуур, халаалт, зүсэлт, өндөр чадлын багажийг зөвхөн зөвшөөрсөн хэсэгт насанд хүрсэн мэргэжилтний хяналтад ашиглана.', 'Engineering teams declare parts, materials and tools in advance. Soldering, heating, cutting and high-power tools only in the approved area under adult specialist supervision.'),
      l('Ирц болон гарцыг бүртгэнэ, энгэрийн үнэмлэх зүүнэ, хонохгүй. Хүүхдийг зөвхөн зөвшөөрөгдсөн насанд хүрэгчид хүлээлгэн өгнө; эрт гарвал хүүхэд хамгааллын хариуцагчид мэдэгдэнэ.', 'Check-in and check-out are recorded, badges are worn, no overnight stay. Children are handed only to an authorised adult; early leave is reported to the safeguarding lead.'),
      l('Оюуны өмч сурагч, хамтран зохиогчдод үлдэнэ. Зураг, бичлэг, төсөл нийтлэхэд тусдаа зөвшөөрөл авна; татгалзсан нь шагналд нөлөөлөхгүй. Хүүхдийн мэдээллийг зөвшөөрөлгүйгээр түнш, гадны үйлчилгээ, AI-д өгөхгүй.', 'IP stays with the students. Publishing photos, video or projects needs separate consent; refusing never affects prizes. Children’s data is never shared with sponsors, external services or AI without consent.'),
    ],
  },
  {
    id: 'complaints',
    title: l('Гомдол', 'Complaints'),
    items: [
      l('Журам эсвэл онооны тооцооны гомдлыг дүн гарснаас хойш 24 цагийн дотор гаргана. Хараат бус хянагч 3 ажлын өдөрт шийдвэрлэнэ.', 'Complaints about procedure or calculation are filed within 24 hours of results; an independent reviewer decides within 3 working days.'),
    ],
  },
];

export const EMERGENCY_NUMBERS: { label: L; number: string }[] = [
  { label: l('Хүүхдийн тусламжийн утас', 'Child helpline'), number: '108' },
  { label: l('Цагдаа', 'Police'), number: '102' },
  { label: l('Түргэн тусламж', 'Ambulance'), number: '103' },
  { label: l('Гал', 'Fire'), number: '101' },
];

/** What to bring on the day (§6). */
export const BRING_LIST: L[] = [
  l('Зөөврийн компьютер, цэнэглэгч (хүсвэл гар, хулгана)', 'Laptop and charger (optional keyboard and mouse)'),
  l('Утас, цэнэглэгч', 'Phone and charger'),
  l('Өөрийн усны сав', 'Your own water bottle'),
  l('Дэвтэр, үзэг', 'Notebook and pen'),
  l('Цахим тасалбар (QR) болон шаардлагатай зөвшөөрлүүд', 'E-ticket (QR) and the required consents'),
  l('Баг бүрт дор хаяж нэг ажилладаг компьютер. Компьютергүй бол урьдчилан мэдэгдэнэ.', 'At least one working computer per team. Without one, tell the organizers in advance.'),
];

/** Participant preparation checklist (end of §16). */
export const PREPARATION_CHECKLIST: L[] = [
  l('Онлайн бүртгэл, сургуулийн баталгаажуулалт, асран хамгаалагчийн зөвшөөрөл бүрэн.', 'Online registration, school confirmation and guardian consent complete.'),
  l('Баг ба чиглэлээ сонгосон, эсвэл баг бүрдүүлэх хүсэлт гаргасан.', 'Team and category chosen, or a team-forming request submitted.'),
  l('Санаа, асуудлын судалгаа, ноорог зураг, ажлын төлөвлөгөө бэлэн; өмнөх ажлаа мэдүүлэхэд бэлэн.', 'Idea, problem research, sketches and work plan ready; prior work ready to declare.'),
  l('Компьютер, цэнэглэгч, програм, файл, хэрэгслээ шалгасан.', 'Computer, charger, software, files and tools checked.'),
  l('Усны сав, тэмдэглэл, цахим тасалбар, шаардлагатай зөвшөөрөл бэлэн.', 'Water bottle, notes, e-ticket and required consents ready.'),
  l('Инженерчлэлийн материал, тусгай багаж, шаардлагатай эрүүл мэндийн мэдээллээ хариуцсан ажилтанд урьдчилан мэдүүлсэн.', 'Engineering materials, special tools and necessary health information declared to the responsible staff in advance.'),
  l('Төсөл илгээх, EXPO, шүүлт, хориотой зүйл, аюулгүй байдлын дүрмийг уншсан.', 'Read the submission, EXPO, judging, prohibited items and safety rules.'),
  l('Ирэх, явах цаг болон авах насанд хүрэгчийг асран хамгаалагчтайгаа тохирсон.', 'Arrival/departure times and the adult picking you up agreed with your guardian.'),
];
