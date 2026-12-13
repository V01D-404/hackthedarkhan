// ALL selectors used by the tutorial recordings live here. When the portal UI changes, update this file only.
// Rules: prefer roles and accessible names (button/link/label text as shown in the Mongolian UI, matching
// src/features/tutorials/content.ts), fall back to stable `name=` attributes the forms post. Every helper
// returns a Playwright Locator; the recorder takes `.first()` and waits for it to be visible.
import type { Locator, Page } from '@playwright/test';

/** Exact on-screen labels (Mongolian UI). Keep in sync with the portal and with tutorials/content.ts. */
export const L = {
  // Public entry and auth
  register: 'Бүртгэл',
  builderRole: 'Builder · Оролцогч',
  mentorRole: 'Mentor · Ментор',
  signIn: 'Нэвтрэх',
  createAccount: 'Бүртгэл үүсгэх',
  // Builder application
  next: 'Дараах',
  send: 'Хүсэлт илгээх',
  policy: 'Дүрэм, нууцлалын нөхцөлтэй танилцаж зөвшөөрлөө.',
  guardian: 'Асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл шаардлагатайг ойлгосон.',
  ageUnder: '18 хүрээгүй',
  skillLegend: 'Миний үндсэн ур чадвар',
  intro: 'Өөрийн товч танилцуулга',
  planLegend: 'Багаа хэрхэн бүрдүүлэх вэ?',
  sizeLegend: 'Подволкны хэмжээ',
  ticketQr: 'QR код авах',
  teamArea: 'Багийн хэсэг',
  // Mentor
  mentorSend: 'Менторын хүсэлт илгээх',
  mentorAdult: 'Би 18 нас хүрсэн',
  account: 'Хувийн тохиргоо',
  twoStep: 'Хоёр алхамт баталгаажуулалт',
  inviteCode: 'Урилгын код',
  checkCode: 'Код шалгах',
  myTeams: 'Миний багууд',
  myExpertise: 'Миний мэргэшил',
  // Team
  teamTab: 'Баг',
  newTeam: 'Шинэ баг үүсгэх · 1–4 хүн',
  teamName: 'Багийн нэр',
  teamOpen: 'Багаа хайлтад харуулж, хүсэлт авах',
  createTeam: 'Баг үүсгэх',
  teamSearch: 'Баг хайх',
  joinRequest: 'Нэгдэх хүсэлт',
  join: 'Нэгдэх',
  decline: 'Татгалзах',
  inviteMember: 'Урих',
  // Project
  projectTab: 'Төсөл илгээх',
  projectTitle: 'Төслийн нэр',
  projectCategory: 'Чиглэл',
  projectSummary: 'Товч танилцуулга',
  projectCodeUrl: 'Кодын холбоос',
  projectDraft: 'Ноорог хадгалах',
  boothTab: 'Үзэсгэлэн',
  // Organizer
  orgSpace: 'Зохион байгуулагч',
  orgHome: 'Ажлын жагсаалт',
  schools: 'Сургууль',
  schoolName: 'Сургуулийн албан ёсны нэр',
  addSchool: 'Жагсаалтад нэмэх',
  review: 'Хүсэлт',
  reviewSearch: 'Хүсэлтийн дугаар, нэр, сургууль',
  admit: 'Оролцох эрх батлах',
  teams: 'Баг, ментор',
  assign: 'Хуваарилах',
  judging: 'Шүүлт',
  newRound: 'Шүүлтийн үе үүсгэх',
  closeRegistration: 'Бүртгэл хаах',
  mcpTab: 'AI холболт (MCP)',
  rights: 'Хэрэглэгчийн эрх',
  publish: 'Дүн нийтлэх',
  // Judge
  judgeHome: 'Миний үнэлгээ',
  round: 'Шүүлтийн үе',
  judgeSearch: 'Лангуу, төсөл эсвэл багийн нэр',
  conflict: 'Ашиг сонирхлын зөрчил мэдэгдэх',
  recuse: 'Шүүхээс татгалзах',
  note: 'Санал (заавал биш · зөвхөн зохион байгуулагчид харна)',
  saveDraft: 'Ноорог хадгалах',
  checkScore: 'Үнэлгээ шалгах',
  noConflict: 'Энэ багтай ашиг сонирхлын зөрчилгүй',
  finalize: 'Батлаад түгжих',
} as const;

const exact = { exact: true } as const;

export function ui(p: Page) {
  const button = (name: string) => p.getByRole('button', { name, ...exact });
  const link = (name: string) => p.getByRole('link', { name, ...exact });
  const clickable = (name: string) => button(name).or(link(name)).or(p.getByRole('radio', { name, ...exact }));
  /** Left/top menu of the portal (`nav[aria-label=Цэс]`). */
  const menu = (name: string) => p.getByRole('navigation', { name: 'Цэс' }).getByRole('link', { name, ...exact });
  /** A field by its visible label text, else by its form name. */
  const field = (label: string, name: string) => p.getByLabel(label).or(p.locator(`[name="${name}"]`));
  const summary = (text: string) => p.locator('summary').filter({ hasText: text });
  return {
    page: p,
    button,
    link,
    clickable,
    menu,
    field,
    summary,
    text: (t: string | RegExp) => p.getByText(t),
    status: () => p.getByRole('status'),
    main: () => p.locator('main'),
    heading: (name: string | RegExp) => p.getByRole('heading', { name }),

    // Public /event entry (role choice + sign in)
    roleChoice: (name: string) => clickable(name).or(p.getByText(name, exact)),
    signIn: () => link(L.signIn).or(button(L.signIn)),
    email: () => p.locator('#email'),
    password: () => p.locator('#password'),

    // Builder application (7 steps: basics, skill, intro, team plan, T-shirt, rules, review)
    applyName: () => p.locator('[name="name"]'),
    applySchool: () => p.locator('select[name="school"]'),
    applyIntro: () => p.locator('textarea[name="intro"]'),
    /** A radio option of the step-by-step form (`Choice`): the whole clickable label around input[name][value]. */
    choice: (name: string, value: string) => p.locator('label').filter({ has: p.locator(`input[type="radio"][name="${name}"][value="${value}"]`) }),
    applyPolicy: () => p.locator('input[name="rules"]'),
    applyGuardian: () => p.locator('input[name="guardian"]'),
    applyStep: () => p.locator('#apply-step'),
    ticketCode: () => p.locator('code').filter({ hasText: /^HTD-/ }),

    // Mentor intake
    mentorName: () => p.locator('[name="name"]'),
    mentorExpertise: (skill: string) => p.getByLabel(skill, exact).or(p.locator(`input[name="expertise"][value="${skill}"]`)),
    mentorBio: () => p.locator('textarea[name="bio"]'),
    mentorAdult: () => p.locator('input[name="adult"]'),
    inviteCode: () => p.locator('input[name="code"]'),
    mentorNote: () => p.locator('textarea[name="note"]'),

    // Team
    teamName: () => p.getByLabel(L.teamName).or(p.locator('form [name="name"]')),
    teamOpen: () => p.getByLabel(L.teamOpen).or(p.locator('input[name="open"]')),
    teamSearch: () => p.getByLabel(L.teamSearch).or(p.locator('input[type="search"]')),
    inviteRow: () => p.locator('article').filter({ hasText: 'Урилга' }),
    requestRow: () => p.locator('article').filter({ has: button(L.inviteMember) }),
    teamCard: (name: string) => p.locator('article').filter({ hasText: name }),

    // Project
    projectTitle: () => p.locator('[name="title"]'),
    projectCategory: () => p.locator('[name="category"]'),
    projectSummary: () => p.locator('textarea[name="summary"]'),
    projectDetail: (key: string) => p.locator(`textarea[name="${key}"]`),
    projectCodeUrl: () => p.locator('input[name="codeUrl"]'),
    projectSubmit: () => p.locator('form button[type="submit"][value="submit"]'),

    // Organizer
    /** The «Ажлын жагсаалт» count grid (Батлагдсан, Хянах хүсэлт, … Ирсэн); a plain <dl> without a label. */
    orgStats: () => p.locator('main dl').first(),
    schoolInput: () => p.getByLabel(L.schoolName).or(p.locator('[name="name"]')),
    reviewSearch: () => p.getByLabel(L.reviewSearch).or(p.locator('input[type="search"]')),
    reviewRow: (text: string) => summary(text),
    reviewConsent: () => p.locator('details[open] input[type="checkbox"]'),
    mentorSelect: () => p.locator('select[name="mentor"]'),
    roundName: () => p.locator('[name="name"]'),

    // Check-in desk (volunteer)
    checkinDirection: (v: 'in' | 'out') => p.locator('label').filter({ has: p.locator(`input[name="direction"][value="${v}"]`) }),
    checkinCode: () => p.locator('input[name="token"]'),

    // Judge desk (src/features/event/judge-desk.tsx)
    roundSelect: () => p.getByLabel(L.round),
    judgeProgress: () => p.getByLabel('Үнэлгээний явц'),
    judgeSearch: () => p.getByLabel(L.judgeSearch).or(p.locator('input[type="search"]')),
    judgeCard: (text: string) => p.locator('article').filter({ hasText: text }),
    /** Number field of criterion `index` (each criterion has −, number, +, and a range slider). */
    score: (card: Locator, index: number) => card.locator('input[type="number"]').nth(index),
    judgeNote: (card: Locator) => card.getByLabel(L.note),
    judgeConfirm: (card: Locator) => card.getByLabel(L.noConflict),

    // MCP (organizer tab, read only in recordings: never create a key on camera)
    mcpStaffEndpoint: () => p.locator('#mcp-endpoint-staff'),
    mcpKeyLabel: () => p.locator('input[name="label"]'),
  };
}

export type UI = ReturnType<typeof ui>;
