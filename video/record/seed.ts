// Synthetic demo world for tutorial recordings, in a DISPOSABLE LOCAL PostgreSQL only.
// Patterns follow scripts/test-darkhan.ts (server functions with synthetic actors) and
// scripts/test-darkhan-browser.ts (session rows + `htd_session` cookie). Every account is `@fixture.test`,
// every name starts with «Туршилт». No real people, no real schools.
//
// The base world is created once in an empty database. Each recording ("take") then gets fresh accounts where the
// tutorial consumes state (a builder who has not applied, a judge assignment that is not locked, …) and the event
// phase that tutorial needs. Run the app against the same DATABASE_URL with HTD_ENROLLMENT=local-test.
import assert from 'node:assert/strict';
import path from 'node:path';
import { and, eq, isNotNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as EVENT } from '../../src/lib/darkhan';
import { hashPassword, hashToken, newToken } from '../../src/server/auth/password';
import { getDb, schema as s, type Tx } from '../../src/server/db/client';
import { operate } from '../../src/server/darkhan-operations';
import { reviewApplication, submitApplication, updateForm } from '../../src/server/os-enrollment';
import { assignJudge, createRound, transitionRound } from '../../src/server/os-judging';
import { answerInvite, createTeam, invite, saveProject, submitProject } from '../../src/server/os-projects';
import type { Actor } from '../../src/server/os-access';

export const PASSWORD = 'synthetic-demo-pass';
export const DOMAIN = '@fixture.test';
export const OWNER_EMAIL = 'owner' + DOMAIN;
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SCHOOLS = ['Туршилт сургууль 1', 'Туршилт сургууль 2', 'Туршилт сургууль 3', 'Туршилт сургууль 4', 'Туршилт сургууль 5', 'Туршилт сургууль 6'];
export const RUBRIC = [
  { key: 'problem', label: 'Асуудал', weight: 20 },
  { key: 'solution', label: 'Шийдэл', weight: 25 },
  { key: 'novelty', label: 'Шинэлэг байдал', weight: 15 },
  { key: 'build', label: 'Хэрэгжилт', weight: 25 },
  { key: 'pitch', label: 'Танилцуулга', weight: 15 },
];

export type Lifecycle = 'REGISTRATION_OPEN' | 'REGISTRATION_CLOSED' | 'EVENT_LIVE';

/** Refuse anything but a loopback PostgreSQL. Returns the database name. */
export function assertLocalDatabase(url = process.env.DATABASE_URL): string {
  assert(url, 'DATABASE_URL is required (a disposable local PostgreSQL, e.g. postgres://agent@127.0.0.1:55583/htd_video)');
  const u = new URL(url);
  assert(['postgres:', 'postgresql:'].includes(u.protocol), 'DATABASE_URL must be postgres://');
  assert(['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname), `refusing non-loopback database host ${u.hostname}`);
  const name = u.pathname.replace(/^\//, '');
  // The cluster's default `postgres` database is shared with other local work: always use a dedicated one.
  assert(name && !['postgres', 'template0', 'template1'].includes(name), 'use a dedicated database such as htd_video, not ' + (name || '(none)'));
  assert(!process.env.VERCEL_ENV && !process.env.VERCEL, 'refusing to seed inside a Vercel environment');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test', 'HTD_ENROLLMENT=local-test is required (local enrollment gate)');
  return name;
}

export const run = async <T>(f: (tx: Tx) => Promise<T>) => (await getDb()).transaction(f);

async function grantsOf(userId: string) {
  const db = await getDb();
  return db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, userId));
}

export interface Person {
  id: string;
  email: string;
  name: string;
}

/** Server-side actor for a synthetic account (MFA verified), as the app builds it from a session. */
export async function actor(p: Person, founder = false): Promise<Actor> {
  return { id: p.id, founder, mfa: true, grants: await grantsOf(p.id) };
}

async function person(email: string): Promise<Person | undefined> {
  const db = await getDb();
  const [u] = await db.select({ id: s.users.id, email: s.users.email }).from(s.users).where(eq(s.users.email, email));
  if (!u) return undefined;
  const [p] = await db.select({ name: s.userProfiles.displayName }).from(s.userProfiles).where(eq(s.userProfiles.userId, u.id));
  return { ...u, name: p?.name ?? '' };
}

async function mustPerson(email: string) {
  const p = await person(email);
  assert(p, `missing seeded account ${email} — run the seed on an empty database first`);
  return p;
}

/** Create a verified synthetic account (TOTP marked enabled for staff so sessions can carry MFA). */
async function createPerson(local: string, name: string, staff: boolean): Promise<Person> {
  const db = await getDb();
  const email = local + DOMAIN;
  const [u] = await db
    .insert(s.users)
    .values({ email, passwordHash: await hashPassword(PASSWORD), emailVerifiedAt: new Date(), totpEnabledAt: staff ? new Date(Date.now() - 5000) : null })
    .returning();
  await db.insert(s.userProfiles).values({ userId: u.id, displayName: name });
  return { id: u.id, email, name };
}

async function grant(p: Person, role: 'organizer' | 'volunteer' | 'mentor' | 'judge') {
  const db = await getDb();
  await db.insert(s.scopedRoleGrants).values({ role, userId: p.id, eventId: EVENT });
}

export async function setPhase(lifecycle: Lifecycle, submissions = lifecycle === 'EVENT_LIVE') {
  const db = await getDb();
  await db.update(s.eventSettings).set({ lifecycle, submissionsApproved: submissions }).where(eq(s.eventSettings.eventId, EVENT));
}

async function owner() {
  return actor(await mustPerson(OWNER_EMAIL), true);
}

/** The approved school with the fewest active applications (keeps every school under the 8-student cap). */
async function leastUsedSchool(): Promise<string> {
  const db = await getDb();
  const rows = await db.select({ key: s.osApplications.schoolKey, status: s.osApplications.status }).from(s.osApplications);
  const count = (name: string) => rows.filter((r) => r.key === name.toLowerCase() && r.status !== 'rejected' && r.status !== 'withdrawn').length;
  return [...SCHOOLS].sort((a, b) => count(a) - count(b))[0];
}

/** A student account with a submitted (and optionally admitted) builder application. */
async function student(local: string, name: string, admit: boolean, skill = 'Код'): Promise<Person> {
  const p = await createPerson(local, name, false);
  const school = await leastUsedSchool();
  await run(async (tx) =>
    submitApplication(tx, await actor(p), EVENT, {
      revision: 1,
      acceptedPolicy: true,
      adult: false,
      answers: { name, school, skill, intro: 'Туршилтын сурагч: жижиг роботын төсөл хийх сонирхолтой.', plan: 'Баг хайж байна' },
    } as never),
  );
  if (admit) await run(async (tx) => reviewApplication(tx, await owner(), EVENT, { userId: p.id, status: 'accepted', verified: true } as never));
  return p;
}

export async function team(captain: Person, name: string, members: Person[] = [], recruiting = true) {
  const t = await run(async (tx) => createTeam(tx, await actor(captain), EVENT, { name, recruiting }));
  // Darkhan flow: the student asks to join, the captain invites («Урих»), the student accepts («Нэгдэх»).
  for (const m of members) {
    await run(async (tx) => operate(tx, await actor(m), { action: 'request', teamId: t.id } as never));
    const inv = await run(async (tx) => invite(tx, await actor(captain), EVENT, { teamId: t.id, userId: m.id }));
    await run(async (tx) => answerInvite(tx, await actor(m), EVENT, { invitationId: inv.id, accept: true }));
  }
  return t;
}

/** The official HTD 2027 project fields (src/lib/darkhan-hardware.ts detailFields), synthetic text only. */
export const DETAILS = {
  problem: 'Туршилт: орой сургуулийн хашаа харанхуй байдаг.',
  solution: 'Нарны хавтанаар цэнэглэгддэг жижиг гэрэл.',
  evidence: 'Цэнэглэгч ажилладаг. Мэдрэгч дутуу.',
  contributions: 'Гишүүн 1 — код. Гишүүн 2 — угсралт.',
  mentorHelp: 'Ментор хэлхээ шалгахад тусалсан.',
  prior: 'Эскиз зураг.',
  ai: 'Кодын тайлбар бичихэд AI ашигласан.',
  sources: 'Нээлттэй сан, MIT лиценз.',
  future: 'Хөдөлгөөний мэдрэгч нэмэх.',
  codeUrl: 'https://example.com/tursilt-kod',
  mediaUrl: '',
};

async function project(captain: Person, title: string, category: 'digital' | 'engineering' | 'open') {
  await run(async (tx) =>
    saveProject(tx, await actor(captain), EVENT, { title, summary: 'Туршилтын төсөл: асуудал, шийдэл, ажилладаг хэсэг. Зохиомол жишээ.', category, details: DETAILS, expectedRevision: 0 } as never),
  );
  return run(async (tx) => submitProject(tx, await actor(captain), EVENT, 1));
}

/**
 * Create the base world in an EMPTY local database: migrations, staff, mentors, schools, students, teams,
 * projects and an open EXPO round. Idempotent: returns early when the owner fixture already exists.
 */
export async function seedWorld(): Promise<{ created: boolean }> {
  const dbName = assertLocalDatabase();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const tables = Number((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count);
  if (tables > 0) {
    const has = await pool.query('select 1 from users where email=$1', [OWNER_EMAIL]).catch(() => ({ rowCount: 0 }));
    await pool.end();
    if (has.rowCount) return { created: false };
    throw new Error(`database ${dbName} is not empty and has no video seed; use a fresh database (see video/README.md)`);
  }
  await migrate(drizzle(pool), { migrationsFolder: path.join(REPO_ROOT, 'drizzle') });
  await pool.end();
  const db = await getDb();

  const own = await createPerson('owner', 'Туршилт Админ', true);
  await db.insert(s.userRoles).values({ userId: own.id, role: 'admin', staffAuthorized: true });
  const org = await createPerson('organizer', 'Туршилт Зохион байгуулагч', true);
  await grant(org, 'organizer');
  const checkin = await createPerson('checkin', 'Туршилт Ирц', true);
  await grant(checkin, 'volunteer');
  const judges = [];
  for (let i = 1; i <= 3; i++) {
    const j = await createPerson('judge' + i, 'Туршилт Шүүгч ' + i, true);
    await grant(j, 'judge');
    judges.push(j);
  }
  await setPhase('REGISTRATION_OPEN', false);
  const o = await actor(own, true);
  await run((tx) => updateForm(tx, o, EVENT, { open: true, policy: 'Туршилтын бодлого — зөвхөн зохиомол өгөгдөл.', policyVersion: 'TEST', questions: [], expectedRevision: 0 }));
  for (const name of SCHOOLS) await run((tx) => operate(tx, o, { action: 'school', name } as never));

  // Mentors apply through the intake (needs the open form) after their grant, so they hold a seat.
  const mentors = [];
  for (const [i, skill] of (['Код', 'Электроник'] as const).entries()) {
    const m = await createPerson('mentor' + (i + 1), 'Туршилт Ментор ' + (i + 1), true);
    await grant(m, 'mentor');
    await run(async (tx) =>
      operate(tx, await actor(m), { action: 'coach', printName: m.name, adult: true, acceptedPolicy: true, revision: 1, expertise: [skill], bio: 'Туршилтын ментор: сурагчдад код, электроникийн зөвлөгөө өгнө.' } as never),
    );
    mentors.push(m);
  }


  // Students: 10 admitted (teams), 3 waiting for review (organizer tutorial).
  const st: Person[] = [];
  for (let i = 1; i <= 10; i++) st.push(await student('student' + String(i).padStart(2, '0'), `Туршилт Сурагч ${String(i).padStart(2, '0')}`, true, i % 2 ? 'Код' : 'Электроник'));
  for (let i = 11; i <= 13; i++) await student('student' + i, `Туршилт Сурагч ${i}`, false);

  const t07 = await team(st[0], 'Туршилт-07', [st[1]]);
  const tSar = await team(st[2], 'Туршилт-Сар', [st[3]], true);
  const tOd = await team(st[4], 'Туршилт-Од', [st[5], st[6]]);
  await team(st[7], 'Туршилт-Гэрэл', [], true);
  // The app assigns mentors automatically (darkhan-mentor-plan.ts); no manual override in the base world.
  void t07;
  void tSar;
  void tOd;
  void mentors;

  // Projects and an open EXPO round (judging happens on the event day).
  await setPhase('EVENT_LIVE', true);
  await project(st[0], 'Туршилт ухаалаг гэрэл', 'engineering');
  await project(st[4], 'Туршилт сургуулийн хуваарь', 'digital');
  const round = await run((tx) => createRound(tx, o, EVENT, { name: 'Туршилт EXPO', minimumJudges: 3, criteria: RUBRIC }));
  await run((tx) => transitionRound(tx, o, EVENT, { roundId: round.id, state: 'open' } as never));
  const subs = await db.select().from(s.osSubmissions);
  for (const sub of subs) for (const j of judges) await run((tx) => assignJudge(tx, o, EVENT, { roundId: round.id, submissionId: sub.id, judgeId: j.id }));
  await setPhase('REGISTRATION_OPEN', false);
  return { created: true };
}

export interface Take {
  /** Account that drives the recording. */
  user: Person;
  /** Other accounts the take needs (background steps). */
  others: Record<string, Person>;
  /** Values the script types or searches for. */
  data: Record<string, string>;
}

const stamp = () => Date.now().toString(36).slice(-5);

/**
 * Per-tutorial state for one recording. Creates fresh synthetic accounts where the tutorial consumes state and
 * sets the event phase the screens need.
 */
export async function prepareTake(tutorial: string): Promise<Take> {
  assertLocalDatabase();
  const id = stamp();
  const o = await owner();
  switch (tutorial) {
    case 'builder': {
      await setPhase('REGISTRATION_OPEN', false);
      const user = await createPerson('builder-' + id, 'Туршилт Builder ' + id, false);
      return { user, others: {}, data: { name: 'Туршилт Сурагч', school: await leastUsedSchool(), skill: 'Электроник', intro: 'Би нарны гэрлээр ажилладаг жижиг төхөөрөмж хийх сонирхолтой.', plan: 'Баг хайж байна', size: 'M' } };
    }
    case 'mentor': {
      await setPhase('REGISTRATION_OPEN', false);
      const user = await createPerson('mentor-candidate-' + id, 'Туршилт Ментор ' + id, false);
      return { user, others: { mentor: await mustPerson('mentor1' + DOMAIN) }, data: { name: 'Туршилт Ментор', bio: 'Програм хангамжийн инженер. Сурагчдад код, AI хэрэгслийн зөвлөгөө өгнө.' } };
    }
    case 'team': {
      await setPhase('REGISTRATION_OPEN', false);
      const user = await student('captain-' + id, 'Туршилт Ахлагч ' + id, true);
      const joiner = await student('joiner-' + id, 'Туршилт Гишүүн ' + id, true);
      // An invitation from an open team so the «Урилга» row is on screen (the student asked, the captain invited).
      const sar = await getTeamByName('Туршилт-Сар');
      const sarCaptain = await captainOf(sar.id);
      await run(async (tx) => operate(tx, await actor(user), { action: 'request', teamId: sar.id } as never));
      await run(async (tx) => invite(tx, await actor(sarCaptain), EVENT, { teamId: sar.id, userId: user.id }));
      // A fresh mentor per take (one mentor guides at most two teams). The app may hand them waiting teams at once;
      // assignMentor() seats another one if needed.
      const mentor = await seatedMentor(id);
      return { user, others: { joiner, mentor }, data: { team: 'Туршилт-Шинэ ' + id, search: 'Туршилт' } };
    }
    case 'submit': {
      await setPhase('REGISTRATION_OPEN', false);
      const user = await student('submitter-' + id, 'Туршилт Илгээгч ' + id, true);
      await team(user, 'Туршилт-Нар ' + id, [], false);
      await setPhase('EVENT_LIVE', true);
      // The nine official fields are saved as a draft beforehand (typing them all would make a very long video);
      // on camera the student writes the title, category and summary, scrolls the fields, adds a link and submits.
      await run(async (tx) =>
        saveProject(tx, await actor(user), EVENT, { title: 'Туршилт ноорог', summary: 'Ноорог', details: { ...DETAILS, codeUrl: '' }, expectedRevision: 0 } as never),
      );
      return { user, others: {}, data: { codeUrl: DETAILS.codeUrl, title: 'Туршилт нарны гэрэл', category: 'engineering', summary: 'Асуудал: орой гэрэлгүй. Шийдэл: нарны гэрэл. Ажилладаг хэсэг: цэнэглэгч. Өмнөх материал: эскиз. AI: кодын тайлбарт ашигласан.' } };
    }
    case 'organizer': {
      await setPhase('REGISTRATION_OPEN', false);
      const pending = await student('pending-' + id, 'Туршилт Хүлээгч ' + id, false);
      const others = { pending, admin: await mustPerson(OWNER_EMAIL), checkin: await mustPerson('checkin' + DOMAIN) };
      // «Туршилт-Сар» starts every take without a mentor (manual unassign = held out of automatic assignment)
      // so the organizer can assign one on camera; pick a seated mentor that still has room for a team.
      await assignMentorId('Туршилт-Сар', null);
      const free = await mentorWithRoom().catch(() => seatMentorWithRoom());
      return { user: await mustPerson('organizer' + DOMAIN), others: { ...others, mentor: free }, data: { school: 'Туршилт сургууль ' + id, search: pending.name } };
    }
    case 'judge': {
      // A fresh team + project assigned to judge1, so every take has an unlocked card.
      await setPhase('REGISTRATION_OPEN', false);
      const cap = await student('expo-' + id, 'Туршилт Баг ' + id, true);
      const teamName = 'Туршилт-' + id;
      await team(cap, teamName, [], false);
      await setPhase('EVENT_LIVE', true);
      const sub = await project(cap, 'Туршилт ухаалаг сав ' + id, 'open');
      const db = await getDb();
      const [round] = await db.select().from(s.osRounds).where(eq(s.osRounds.eventId, EVENT));
      const judges = await Promise.all([1, 2, 3].map((i) => mustPerson('judge' + i + DOMAIN)));
      for (const j of judges) await run((tx) => assignJudge(tx, o, EVENT, { roundId: round.id, submissionId: sub.id, judgeId: j.id }));
      const [p] = await db.select().from(s.osProjects).where(eq(s.osProjects.teamId, (await getTeamByName(teamName)).id));
      return { user: judges[0], others: {}, data: { booth: 'booth-' + p.booth, team: teamName, round: round.name } };
    }
    case 'mcp': {
      // The public get_event_info answer must say registration is closed, as in production.
      await setPhase('REGISTRATION_CLOSED', false);
      return { user: await mustPerson('organizer' + DOMAIN), others: {}, data: {} };
    }
    default:
      throw new Error('unknown tutorial ' + tutorial);
  }
}

async function getTeamByName(name: string) {
  const db = await getDb();
  const [t] = await db.select().from(s.osTeams).where(and(eq(s.osTeams.eventId, EVENT), eq(s.osTeams.name, name)));
  assert(t, 'missing team ' + name);
  return t;
}

async function captainOf(teamId: string): Promise<Person> {
  const db = await getDb();
  const [t] = await db.select().from(s.osTeams).where(eq(s.osTeams.id, teamId));
  assert(t?.captainId, 'team has no captain');
  const [u] = await db.select({ id: s.users.id, email: s.users.email }).from(s.users).where(eq(s.users.id, t.captainId));
  return { ...u, name: '' };
}

/** Background step used during takes: admit a builder application (organizer review via the server rules). */
export async function admit(p: Person) {
  await run(async (tx) => reviewApplication(tx, await owner(), EVENT, { userId: p.id, status: 'accepted', verified: true } as never));
}

/** Background step: `joiner` asks to join the captain's team. */
export async function requestToJoin(joiner: Person, teamName: string) {
  const t = await getTeamByName(teamName);
  await run(async (tx) => operate(tx, await actor(joiner), { action: 'request', teamId: t.id } as never));
}

/** What the captain's «Урих» button does (server rules), for the DB check only. */
export async function captainInvites(captain: Person, teamName: string, member: Person) {
  const t = await getTeamByName(teamName);
  await run(async (tx) => invite(tx, await actor(captain), EVENT, { teamId: t.id, userId: member.id }));
}

/** Background step: `member` accepts the pending invitation of `teamName` (after the captain pressed «Урих»). */
export async function acceptInvite(member: Person, teamName: string) {
  const t = await getTeamByName(teamName);
  const db = await getDb();
  const [inv] = await db
    .select()
    .from(s.osTeamInvites)
    .where(and(eq(s.osTeamInvites.teamId, t.id), eq(s.osTeamInvites.userId, member.id), eq(s.osTeamInvites.state, 'pending')));
  assert(inv, 'no pending invitation for ' + member.email);
  await run(async (tx) => answerInvite(tx, await actor(member), EVENT, { invitationId: inv.id, accept: true }));
}

/**
 * Background step: make sure the team has a mentor. The app usually assigns one automatically when the team forms;
 * only when it did not is `mentor` (or another seated mentor with room) assigned as an organizer override.
 */
export async function assignMentor(teamName: string, mentor?: Person) {
  const t = await getTeamByName(teamName);
  const db = await getDb();
  const [g] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, t.id));
  if (g) return;
  const load = await mentorLoad();
  let pick = mentor && (load.get(mentor.id) ?? 0) < 2 ? mentor : await mentorWithRoom().catch(() => undefined);
  // Every seated mentor may already guide two teams: seat more synthetic mentors. The app hands a newly seated
  // mentor waiting teams automatically, possibly this one, so re-check after each.
  for (let i = 0; !pick && i < 4; i++) {
    const fresh = await seatedMentor(stamp() + i);
    const [again] = await db.select().from(s.osGuidance).where(eq(s.osGuidance.teamId, t.id));
    if (again) return;
    if (((await mentorLoad()).get(fresh.id) ?? 0) < 2) pick = fresh;
  }
  assert(pick, 'could not find or seat a mentor with room; recreate the demo database');
  await assignMentorId(teamName, pick.id);
}

/** Seat synthetic mentors until one still has room after the app's automatic assignment. */
async function seatMentorWithRoom(): Promise<Person> {
  for (let i = 0; i < 4; i++) {
    const fresh = await seatedMentor(stamp() + i);
    if (((await mentorLoad()).get(fresh.id) ?? 0) < 2) return fresh;
  }
  throw new Error('could not seat a mentor with room; recreate the demo database');
}

/** A new synthetic mentor with a grant and a seat (intake through the server rules; needs the open form). */
async function seatedMentor(id: string): Promise<Person> {
  const mentor = await createPerson('mentor-' + id, 'Туршилт Ментор ' + id, true);
  await grant(mentor, 'mentor');
  await run(async (tx) =>
    operate(tx, await actor(mentor), { action: 'coach', printName: mentor.name, adult: true, acceptedPolicy: true, revision: 1, expertise: ['Код'], bio: 'Туршилтын ментор: сурагчдад кодын зөвлөгөө өгнө.' } as never),
  );
  return mentor;
}

/** Teams per mentor (guidance rows). */
async function mentorLoad() {
  const db = await getDb();
  const rows = await db.select().from(s.osGuidance).where(eq(s.osGuidance.eventId, EVENT));
  const load = new Map<string, number>();
  for (const r of rows) load.set(r.mentorId, (load.get(r.mentorId) ?? 0) + 1);
  return load;
}

/** A seated synthetic mentor guiding fewer than two teams. */
async function mentorWithRoom(): Promise<Person> {
  const db = await getDb();
  const load = await mentorLoad();
  const seated = await db
    .select({ id: s.users.id, email: s.users.email, name: s.userProfiles.displayName })
    .from(s.osMentorIntake)
    .innerJoin(s.users, eq(s.users.id, s.osMentorIntake.userId))
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.osMentorIntake.userId))
    .where(and(eq(s.osMentorIntake.eventId, EVENT), isNotNull(s.osMentorIntake.seat)))
    .orderBy(s.osMentorIntake.seat);
  const m = seated.find((r) => (load.get(r.id) ?? 0) < 2);
  assert(m, 'no seated mentor has room for another team; recreate the demo database');
  return { id: m.id, email: m.email, name: m.name ?? '' };
}

async function assignMentorId(teamName: string, mentorId: string | null) {
  const t = await getTeamByName(teamName);
  await run(async (tx) => operate(tx, await owner(), { action: 'mentor', teamId: t.id, mentorId } as never));
}

/** A fresh MFA-verified session for `p`, as the `htd_session` cookie for `origin` (plain http, loopback). */
export async function sessionCookie(p: Person, origin: string) {
  const db = await getDb();
  const token = newToken();
  await db.insert(s.sessions).values({ userId: p.id, tokenHash: hashToken(token), mfaAt: new Date(), expiresAt: new Date(Date.now() + 2 * 3600_000) });
  return [{ name: 'htd_session', value: token, url: origin }];
}

/** Close the shared pool so CLIs exit. */
export async function closeDb() {
  const db = (await getDb()) as unknown as { $client?: { end?: () => Promise<void> } };
  await db.$client?.end?.().catch(() => undefined);
}
