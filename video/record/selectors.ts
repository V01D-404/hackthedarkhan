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
  judgeSearch: 'Баг, төсөл эсвэл лангууны дугаар',
  conflict: 'Ашиг сонирхлын зөрчил мэдэгдэх',
  note: 'Санал (заавал биш)',
  saveDraft: 'Ноорог хадгалах',
  noConflict: 'Ашиг сонирхлын зөрчилгүй',
  finalize: 'Үнэлгээ батлах',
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

    // Builder application (4 steps)
    applyName: () => p.locator('[name="name"]'),
    applySchool: () => p.locator('[name="school"]'),
    applyAge: () => p.locator('[name="age"]'),
    applySkill: () => p.locator('[name="skill"]'),
    applyIntro: () => p.locator('textarea[name="intro"]'),
    applyPlan: () => p.locator('[name="plan"]'),
    applyPolicy: () => p.locator('input[name="policy"]'),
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
    schoolInput: () => p.getByLabel(L.schoolName).or(p.locator('[name="name"]')),
    reviewSearch: () => p.getByLabel(L.reviewSearch).or(p.locator('input[type="search"]')),
    reviewRow: (text: string) => summary(text),
    reviewConsent: () => p.locator('details[open] input[type="checkbox"]'),
    mentorSelect: () => p.locator('select[name="mentor"]'),
    roundName: () => p.locator('[name="name"]'),

    // Judge
    roundSelect: () => p.getByLabel(L.round),
    judgeSearch: () => p.getByLabel(L.judgeSearch).or(p.locator('input[type="search"]')),
    judgeCard: (text: string) => p.locator('article').filter({ hasText: text }),
    score: (card: Locator, index: number) => card.locator('input[type="number"]').nth(index),
    judgeNote: (card: Locator) => card.locator('textarea[name="note"]'),
    judgeConfirm: (card: Locator) => card.locator('input[name="confirm"]'),

    // MCP (organizer tab, read only in recordings: never create a key on camera)
    mcpKeyLabel: () => p.locator('input[name="label"]'),
  };
}

export type UI = ReturnType<typeof ui>;
