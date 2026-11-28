// Deterministic fictional seed. Same input -> same state, every reset.
// No real names, schools, contact data or identities. Display names are "Builder X" labels.
import type {
  Affiliation,
  AgeBand,
  Applicant,
  Assignment,
  CategoryId,
  DemoState,
  EquipmentItem,
  Experience,
  JudgeProfile,
  Loan,
  LogEntry,
  Project,
  Score,
  Skill,
  Team,
} from './types';
import { l } from '@/lib/i18n/core';

export const SCHEMA_VERSION = 5; // v5: bilingual seed text + log messages
export const STORAGE_KEY = 'htd-demo-state';

/** FNV-1a → 4 uppercase hex chars. Opaque: the token never contains a name or identity. */
export function opaqueToken(seed: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `HTD-DEMO-${(h & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}

export const DEMO_APPLICANT = {
  id: 'demo-001',
  token: 'HTD-DEMO-A7F2', // from demo-config.json
};

type SeedRow = [
  letter: string,
  band: AgeBand,
  skills: Skill[],
  category: CategoryId,
  affiliation: Affiliation,
  experience: Experience,
  team: string | null,
  openToTeam: boolean,
  checkIn: null | { at: string; merch?: boolean; lunch?: boolean; out?: string },
];

// B–F mirror demo-config.json "matchExamples" (+F as the 5th-member test).
const ROWS: SeedRow[] = [
  ['B', 'Youth', ['Backend', 'Testing'], 'digital', 'school', 'some', null, true, null],
  ['C', 'Youth', ['AI', 'Data'], 'digital', 'school', 'experienced', null, true, null],
  ['D', 'Youth', ['Pitch', 'Research'], 'digital', 'independent', 'first', null, true, null],
  ['E', 'Open', ['Backend'], 'digital', 'university', 'experienced', null, true, null],
  ['F', 'Youth', ['Hardware', 'Electronics'], 'engineering', 'province', 'some', null, true, null],
  ['G', 'Junior', ['Design', '3D'], 'open', 'school', 'first', null, true, null],
  ['H', 'Junior', ['Research', 'Pitch'], 'engineering', 'school', 'first', null, true, null],
  ['I', 'Open', ['Design', 'Business'], 'open', 'independent', 'some', null, true, null],
  ['J', 'Youth', ['Frontend'], 'digital', 'province', 'some', null, false, null],
  ['K', 'Youth', ['Electronics', 'Hardware'], 'engineering', 'school', 'experienced', 'team-01', false, { at: '08:04', merch: true, lunch: true }],
  ['L', 'Youth', ['3D', 'Design'], 'engineering', 'school', 'some', 'team-01', false, { at: '08:06', merch: true, lunch: true }],
  ['M', 'Youth', ['Pitch', 'Research'], 'engineering', 'school', 'first', 'team-01', false, { at: '08:07', merch: true }],
  ['N', 'Open', ['Backend', 'Data'], 'digital', 'university', 'experienced', 'team-02', false, { at: '08:02', merch: true, lunch: true }],
  ['O', 'Open', ['Frontend', 'Design'], 'digital', 'university', 'experienced', 'team-02', false, { at: '08:03', merch: true, lunch: true }],
  ['P', 'Open', ['AI', 'Testing'], 'digital', 'university', 'some', 'team-02', false, { at: '08:09', merch: true, lunch: true }],
  ['Q', 'Open', ['Pitch', 'Business'], 'digital', 'province', 'some', 'team-02', false, { at: '08:11', merch: true }],
  ['R', 'Youth', ['Frontend', 'AI'], 'digital', 'school', 'some', 'team-03', false, { at: '08:15' }],
  ['S', 'Youth', ['Design', 'Video'], 'digital', 'school', 'first', 'team-03', false, null],
  ['T', 'Open', ['Business', 'Research'], 'open', 'independent', 'experienced', 'team-04', false, { at: '08:01', merch: true, lunch: true }],
  ['U', 'Open', ['Hardware', '3D'], 'open', 'province', 'some', 'team-04', false, { at: '08:05', merch: true, lunch: true }],
  ['V', 'Open', ['Video', 'Design'], 'open', 'university', 'some', 'team-04', false, { at: '08:12' }],
  ['W', 'Junior', ['Electronics', 'Pitch'], 'engineering', 'school', 'first', 'team-05', false, { at: '08:20', merch: true }],
  ['X', 'Junior', ['3D', 'Hardware'], 'engineering', 'school', 'first', 'team-05', false, { at: '08:21', merch: true }],
  ['Y', 'Junior', ['Research', 'Design'], 'engineering', 'school', 'first', 'team-05', false, { at: '08:22' }],
  ['Z', 'Open', ['Business', 'Video'], 'open', 'independent', 'some', null, false, null],
];

function seedApplicants(): Applicant[] {
  return ROWS.map(([letter, ageBand, skills, category, affiliation, experience, team, openToTeam, ci], i) => ({
    id: `seed-${letter.toLowerCase()}`,
    displayName: `Builder ${letter}`,
    ageBand,
    experience,
    skills,
    category,
    affiliation,
    teamPreference: team ? 'have-team' : openToTeam ? 'find-team' : 'solo',
    openToTeam,
    status: letter === 'Z' ? 'waitlist' : letter === 'J' ? 'review' : 'accepted',
    ticketToken: opaqueToken(`seed-${letter}-${i}`),
    teamId: team,
    consentExample: true,
    origin: 'seed',
    checkIn: {
      checkedInAt: ci?.at ?? null,
      checkedOutAt: ci?.out ?? null,
      merch: Boolean(ci?.merch),
      lunch: Boolean(ci?.lunch),
      dinner: false,
    },
  }));
}

function seedTeams(): Team[] {
  const t = (id: string, name: Team['name'], category: CategoryId, ageBand: AgeBand, letters: string[]): Team => ({
    id,
    name,
    category,
    ageBand,
    memberIds: letters.map((l) => `seed-${l.toLowerCase()}`),
    origin: 'seed',
  });
  return [
    t('team-01', l('Цахилгаан Тарвага', 'Electric Marmots'), 'engineering', 'Youth', ['K', 'L', 'M']),
    t('team-02', l('Хөх Хэлхээ', 'Blue Circuit'), 'digital', 'Open', ['N', 'O', 'P', 'Q']),
    t('team-03', l('Тал Лаб', 'Steppe Lab'), 'digital', 'Youth', ['R', 'S']),
    t('team-04', l('Ногоон Дархан', 'Green Darkhan'), 'open', 'Open', ['T', 'U', 'V']),
    t('team-05', l('Бяцхан Инженерүүд', 'Little Engineers'), 'engineering', 'Junior', ['W', 'X', 'Y']),
  ];
}

function seedProjects(): Project[] {
  const base = { origin: 'seed' as const, status: 'submitted' as const, updatedAt: '15:40', submittedAt: '15:40', mockFiles: [] as Project['mockFiles'], priorWork: false, priorWorkDetail: '' };
  return [
    {
      ...base,
      id: 'proj-01',
      teamId: 'team-01',
      title: l('Хүлэмжийн чийгшлийн мэдрэгч', 'Greenhouse moisture sensor'),
      category: 'engineering',
      kind: 'hybrid',
      problem: l('Сургуулийн хүлэмжид ургамал усалгааны хоцролтоос болж хатдаг.', 'Plants in the school greenhouse dry out because watering comes too late.'),
      solution: l('Хөрсний чийгшлийн мэдрэгч + Arduino дохиолол, гэрлийн индикатортой энгийн хайрцаг.', 'A soil-moisture sensor + Arduino alarm in a simple box with a light indicator.'),
      evidence: l('3 удаагийн туршилтын хэмжилт, ажиллаж буй прототипын тайлбар, хэлхээний зураг.', 'Measurements from 3 test runs, a description of the working prototype, a circuit diagram.'),
      repoUrl: '',
      demoUrl: '',
      mockFiles: [l('hulemj-prototype.jpg (жишээ нэр)', 'hulemj-prototype.jpg (example name)'), l('helhee.pdf (жишээ нэр)', 'helhee.pdf (example name)')],
      aiUse: 'assist',
      aiDetail: l('Кодын алдаа тайлбарлуулахад AI туслах ашигласан.', 'Used an AI assistant to explain code errors.'),
      submittedAt: '15:21',
      updatedAt: '15:21',
    },
    {
      ...base,
      id: 'proj-02',
      teamId: 'team-02',
      title: l('Автобусны дүүргэлт харуулагч', 'Bus occupancy display'),
      category: 'digital',
      kind: 'software',
      problem: l('Хотын автобус дүүрсэн эсэхийг зогсоол дээр мэдэх боломжгүй.', 'At the stop you cannot tell whether the city bus is already full.'),
      solution: l('Жолоочийн нэг товчлуурын оролтоор дүүргэлтийг вэб самбарт харуулдаг прототип.', 'A prototype that shows occupancy on a web board from a single driver button.'),
      evidence: l('Ажиллах демо, 5 хэрэглэгчийн туршилтын тэмдэглэл, хязгаарлалтын тайлбар.', 'A working demo, notes from 5 user tests, a description of limitations.'),
      repoUrl: 'https://example.org/demo/bus-load',
      demoUrl: 'https://example.org/demo/bus-load-live',
      aiUse: 'none',
      aiDetail: '',
      submittedAt: '15:48',
      updatedAt: '15:48',
    },
    {
      ...base,
      id: 'proj-03',
      teamId: 'team-03',
      title: l('Хичээлийн хуваарийн туслах', 'Class timetable helper'),
      category: 'digital',
      kind: 'software',
      problem: l('Сурагчид өөрчлөгдсөн хуваарийг цаг тухайд нь мэддэггүй.', 'Students do not learn about timetable changes in time.'),
      solution: l('Ангийн хуваарийн өөрчлөлтийг нэг дор харуулдаг энгийн веб апп.', 'A simple web app that shows class timetable changes in one place.'),
      evidence: l('Дэлгэцийн бичлэгийн тайлбар, 2 ангийн жишээ өгөгдөл (зохиомол).', 'A screen-recording walkthrough, sample data for 2 classes (fictional).'),
      repoUrl: 'https://example.org/demo/schedule-helper',
      demoUrl: '',
      aiUse: 'significant',
      aiDetail: l('UI текстийн ноорог болон тестийн өгөгдлийг AI-аар бэлтгэсэн, багийн гишүүд хянасан.', 'UI copy drafts and test data were prepared with AI and reviewed by the team.'),
      submittedAt: '15:55',
      updatedAt: '15:55',
    },
    {
      ...base,
      id: 'proj-04',
      teamId: 'team-04',
      title: l('Дахин ашиглах савны цэг', 'Reusable container point'),
      category: 'open',
      kind: 'physical',
      problem: l('Кафе, дэлгүүрт нэг удаагийн сав их хаягддаг.', 'Cafés and shops throw away a lot of single-use containers.'),
      solution: l('Буцаан авах картон загвар цэг, барьцааны энгийн систем, бизнес загварын тооцоо.', 'A cardboard model return point, a simple deposit system and a business-model estimate.'),
      evidence: l('Картон прототип, 12 хүний санал асуулга, зардлын тооцоо.', 'A cardboard prototype, a 12-person survey, a cost estimate.'),
      repoUrl: '',
      demoUrl: '',
      mockFiles: [l('sav-tseg-prototype.jpg (жишээ нэр)', 'sav-tseg-prototype.jpg (example name)')],
      aiUse: 'none',
      aiDetail: '',
      submittedAt: '15:30',
      updatedAt: '15:30',
    },
    {
      ...base,
      id: 'proj-05',
      teamId: 'team-05',
      title: l('Цас түрэгч робот загвар', 'Snow-plough robot model'),
      category: 'engineering',
      kind: 'physical',
      problem: l('Сургуулийн гарцанд өглөө цас цэвэрлэх хүн хүрэлцдэггүй.', 'There are not enough people to clear snow at the school entrance in the morning.'),
      solution: l('Серво мотортой жижиг загвар робот, замын туршилт хийсэн.', 'A small model robot with servo motors, tested on a track.'),
      evidence: l('Туршилтын видео тайлбар, загварын зураг, дараагийн алхам.', 'A test video walkthrough, model drawings, next steps.'),
      repoUrl: '',
      demoUrl: '',
      mockFiles: [l('robot-video.mp4 (жишээ нэр)', 'robot-video.mp4 (example name)')],
      aiUse: 'none',
      aiDetail: '',
      submittedAt: '15:12',
      updatedAt: '15:12',
    },
  ];
}

export const JUDGES: JudgeProfile[] = [
  { id: 'judge-01', name: l('Шүүгч 01', 'Judge 01'), focus: l('Инженерчлэл, hardware', 'Engineering, hardware') },
  { id: 'judge-02', name: l('Шүүгч 02', 'Judge 02'), focus: l('Програм хангамж, AI', 'Software, AI') },
  { id: 'judge-03', name: l('Шүүгч 03', 'Judge 03'), focus: l('Нээлттэй инноваци, бизнес', 'Open innovation, business') },
];

/** Deterministic judge pair per category: two independent human reviews per project. */
export const JUDGE_PAIRS: Record<CategoryId, [string, string]> = {
  digital: ['judge-02', 'judge-01'],
  engineering: ['judge-01', 'judge-03'],
  open: ['judge-03', 'judge-02'],
};

function seedAssignments(): Assignment[] {
  const a = (projectId: string, judgeId: string, conflict: Assignment['conflict'] = null): Assignment => ({
    id: `${projectId}:${judgeId}`,
    projectId,
    judgeId,
    conflict,
    status: 'open',
  });
  return [
    a('proj-01', 'judge-01'),
    a('proj-01', 'judge-03'),
    a('proj-02', 'judge-02'),
    a('proj-02', 'judge-01'),
    a('proj-03', 'judge-02'),
    a('proj-03', 'judge-01'),
    a('proj-04', 'judge-03'),
    a('proj-04', 'judge-02'),
    a('proj-05', 'judge-01', l('Энэ багийн бэлтгэлд ментороор оролцсон (жишээ мэдүүлэг)', 'Mentored this team during preparation (example declaration)')),
    a('proj-05', 'judge-03'),
  ];
}

const emptyCriteria = () => ({ prototype: null, innovation: null, value: null, feasibility: null, demo: null });

function seedScores(): Score[] {
  const s = (projectId: string, judgeId: string, c: [number, number, number, number, number] | null, status: 'draft' | 'locked', note: Score['note']): Score => ({
    id: `${projectId}:${judgeId}`,
    projectId,
    judgeId,
    criteria: c ? { prototype: c[0], innovation: c[1], value: c[2], feasibility: c[3], demo: c[4] } : emptyCriteria(),
    note,
    status,
    lockedAt: status === 'locked' ? '16:52' : null,
  });
  return [
    s('proj-02', 'judge-02', [24, 17, 16, 11, 8], 'locked', l('Ажиллах демо тодорхой, туршилтын тэмдэглэл сайн.', 'Clear working demo, good test notes.')),
    s('proj-02', 'judge-01', [22, 18, 15, 12, 7], 'locked', l('Хэрэглэгчийн туршилт бодитой, өргөтгөх боломжтой.', 'Realistic user testing; room to scale.')),
    s('proj-04', 'judge-03', [19, 20, 17, 11, 9], 'locked', l('Бизнес загварын тооцоо үнэмшилтэй.', 'The business-model estimate is convincing.')),
    s('proj-01', 'judge-03', [26, 18, 17, 12, 8], 'locked', l('Хэмжилтийн нотолгоо сайн.', 'Strong measurement evidence.')),
    { ...s('proj-01', 'judge-01', null, 'draft', ''), criteria: { prototype: 25, innovation: 17, value: null, feasibility: null, demo: null } },
  ];
}

function seedEquipment(): EquipmentItem[] {
  return [
    { id: 'eq-arduino', name: l('Arduino Uno иж бүрдэл', 'Arduino Uno kit'), total: 10, outOfService: 0, supervised: false, note: l('Танхимын зээлийн актаар (санал)', 'Under the venue loan agreement (proposed)') },
    { id: 'eq-sensor', name: l('Мэдрэгчийн багц', 'Sensor pack'), total: 8, outOfService: 0, supervised: false, note: l('Чийг, гэрэл, температур', 'Moisture, light, temperature') },
    { id: 'eq-breadboard', name: l('Breadboard + холбох утас', 'Breadboard + jumper wires'), total: 15, outOfService: 0, supervised: false, note: '' },
    { id: 'eq-servo', name: l('Серво мотор', 'Servo motor'), total: 12, outOfService: 0, supervised: false, note: '' },
    { id: 'eq-multimeter', name: l('Мультиметр', 'Multimeter'), total: 4, outOfService: 0, supervised: false, note: '' },
    { id: 'eq-solder', name: l('Гагнуурын станц', 'Soldering station'), total: 2, outOfService: 0, supervised: true, note: l('Зөвхөн насанд хүрсэн хариуцагчийн хяналттай', 'Only under supervision of a responsible adult') },
  ];
}

function seedLoans(): Loan[] {
  return [
    { id: 'loan-01', itemId: 'eq-arduino', teamId: 'team-01', outAt: '09:05', conditionOut: 'good', returnedAt: null, conditionIn: null },
    { id: 'loan-02', itemId: 'eq-sensor', teamId: 'team-01', outAt: '09:06', conditionOut: 'good', returnedAt: null, conditionIn: null },
    { id: 'loan-03', itemId: 'eq-arduino', teamId: 'team-05', outAt: '09:12', conditionOut: 'good', returnedAt: null, conditionIn: null },
    { id: 'loan-04', itemId: 'eq-servo', teamId: 'team-05', outAt: '09:13', conditionOut: 'good', returnedAt: null, conditionIn: null },
    { id: 'loan-05', itemId: 'eq-multimeter', teamId: 'team-04', outAt: '10:20', conditionOut: 'good', returnedAt: '12:40', conditionIn: 'check' },
  ];
}

function seedLog(): LogEntry[] {
  return [
    { id: 'log-s5', at: '16:52', kind: 'lock', message: l('Шүүгч 02 · Автобусны дүүргэлт харуулагч — оноо түгжигдсэн', 'Judge 02 · Bus occupancy display — score locked') },
    { id: 'log-s4', at: '12:40', kind: 'return', message: l('Мультиметр буцаагдсан · Ногоон Дархан · шалгах шаардлагатай', 'Multimeter returned · Green Darkhan · needs a check') },
    { id: 'log-s3', at: '09:13', kind: 'loan', message: l('Серво мотор олгосон · Бяцхан Инженерүүд', 'Servo motor lent · Little Engineers') },
    { id: 'log-s2', at: '08:22', kind: 'checkin', message: l('Builder Y check-in хийсэн', 'Builder Y checked in') },
    { id: 'log-s1', at: '08:01', kind: 'checkin', message: l('Builder T check-in хийсэн', 'Builder T checked in') },
  ];
}

export function createSeed(): DemoState {
  return {
    version: SCHEMA_VERSION,
    currentApplicantId: null,
    currentJudgeId: 'judge-01',
    applicants: seedApplicants(),
    teams: seedTeams(),
    invites: [],
    dismissedSuggestions: [],
    projects: seedProjects(),
    judges: JUDGES,
    assignments: seedAssignments(),
    scores: seedScores(),
    equipment: seedEquipment(),
    loans: seedLoans(),
    log: seedLog(),
    submissionsLocked: false,
    resultsPublished: false,
    tour: { active: false, step: 0 },
    seq: 1,
  };
}

/** Live mode starts from nothing: real data only ever comes from the server. */
export function emptyState(): DemoState {
  return { ...createSeed(), applicants: [], teams: [], invites: [], projects: [], judges: [], assignments: [], scores: [], equipment: [], loans: [], log: [], currentJudgeId: '' };
}

/** Light structural validation for data coming back from localStorage. */
export function isValidState(x: unknown): x is DemoState {
  if (!x || typeof x !== 'object') return false;
  const s = x as Partial<DemoState>;
  const arrays: (keyof DemoState)[] = ['applicants', 'teams', 'invites', 'projects', 'judges', 'assignments', 'scores', 'equipment', 'loans', 'log', 'dismissedSuggestions'];
  if (s.version !== SCHEMA_VERSION) return false;
  if (!arrays.every((k) => Array.isArray(s[k]))) return false;
  if (typeof s.submissionsLocked !== 'boolean' || typeof s.resultsPublished !== 'boolean') return false;
  if (!s.tour || typeof s.tour.step !== 'number') return false;
  if (typeof s.currentJudgeId !== 'string' || typeof s.seq !== 'number') return false;
  return (s.applicants as Applicant[]).every((a) => typeof a.id === 'string' && typeof a.ticketToken === 'string' && !!a.checkIn);
}
