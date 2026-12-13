// Pure, deterministic team and mentor matching for HACK THE DARKHAN 2027. No I/O: same input → same output.
// Used by src/server/darkhan-teams.ts (views) and src/server/darkhan-mentor-plan.ts (preview/apply).
import { categoryLabels, skills } from '@/lib/darkhan';

export type Category = keyof typeof categoryLabels;
/** Fixed rules (official §3, §7): teams 1–4, ≤40 teams, ≤2 teams per mentor, 20 mentors. */
export const TEAM_MAX = 4;
export const TEAMS_MAX = 40;
export const MENTOR_TEAMS = 2;
export const MENTOR_POOL = 20;
export const SEEKING_PLAN = 'Баг хайж байна';

/** Skills each category usually needs; a team missing them gets complementary suggestions. */
export const coreSkills: Record<Category, readonly string[]> = {
  digital: ['Код', 'AI'],
  engineering: ['Электроник', 'Код'],
  open: ['Судалгаа', 'Дизайн', 'Илтгэл'],
};
export const isCategory = (v: unknown): v is Category => typeof v === 'string' && Object.hasOwn(categoryLabels, v);
export const isSkill = (v: unknown): v is string => typeof v === 'string' && (skills as readonly string[]).includes(v);

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const ordered = (list: Iterable<string>) => {
  const set = new Set(list);
  return (skills as readonly string[]).filter((s) => set.has(s));
};

export type TeamCard = {
  id: string;
  category: Category | null;
  /** Skills of current members (from their applications). */
  present: string[];
  /** Skills the team says it is looking for. */
  wanted: string[];
  size: number;
  max: number;
};
export type Seeker = { id: string; skill: string; order: number };
export type Ranked<T> = { item: T; score: number; reasons: string[] };

/** Skills a team lacks for its category (core skills not present). */
export function missing(team: Pick<TeamCard, 'category' | 'present'>) {
  return team.category ? coreSkills[team.category].filter((s) => !team.present.includes(s)) : [];
}

function fit(team: TeamCard, skill: string) {
  const wanted = team.wanted.includes(skill);
  const absent = !team.present.includes(skill);
  const core = absent && missing(team).includes(skill);
  return { wanted, absent, core, score: (wanted ? 3 : 0) + (absent ? 2 : 0) + (core ? 1 : 0) };
}

/** Teams for a solo student: prefer teams missing the student's skill; tie-break fewer members, then id. */
export function recommendTeams(student: { skill: string }, teams: readonly TeamCard[], limit = 5): Ranked<TeamCard>[] {
  return teams
    .filter((t) => t.size < t.max)
    .map((t) => {
      const f = fit(t, student.skill);
      const reasons: string[] = [];
      if (f.wanted) reasons.push(`Энэ баг ${student.skill} чадвартай гишүүн хайж байна`);
      if (f.absent) reasons.push(`Энэ багт ${student.skill} дутуу`);
      if (f.core) reasons.push(`${categoryLabels[t.category!]} чиглэлд ${student.skill} хэрэгтэй`);
      reasons.push(`${t.max - t.size} сул байр`);
      return { item: t, score: f.score, reasons };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || a.item.size - b.item.size || cmp(a.item.id, b.item.id))
    .slice(0, limit);
}

/** Opted-in solo students for a team with free places; tie-break queue order, then id. */
export function recommendStudents(team: TeamCard, seekers: readonly Seeker[], limit = 5): Ranked<Seeker>[] {
  if (team.size >= team.max) return [];
  return seekers
    .map((s) => {
      const f = fit(team, s.skill);
      const reasons: string[] = [];
      if (f.absent) reasons.push(`Танай багт ${s.skill} дутуу`);
      if (f.wanted) reasons.push(`Танай баг ${s.skill} хайж байна`);
      if (f.core) reasons.push(`${categoryLabels[team.category!]} чиглэлд хэрэгтэй`);
      return { item: s, score: f.score, reasons };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || a.item.order - b.item.order || cmp(a.item.id, b.item.id))
    .slice(0, limit);
}

export type PlanTeam = {
  id: string;
  /** Stable processing order (creation order). */
  rank: number;
  category: Category | null;
  present: string[];
  wanted: string[];
  /** Current mentor, if any. */
  current: string | null;
  /** Manual organizer assignment or a mentor note: never changed automatically. */
  pinned: boolean;
  /** Organizer removed the mentor on purpose: never assigned automatically. */
  hold: boolean;
};
export type PlanMentor = { id: string; skills: string[]; categories: Category[] };
export type PlanPair = { teamId: string; mentorId: string; score: number; load: number; reasons: string[]; kept: boolean };
export type MentorPlan = {
  pairs: PlanPair[];
  pinned: { teamId: string; mentorId: string }[];
  held: string[];
  uncovered: string[];
  load: Record<string, number>;
};

/** Categories a mentor covers: explicit focus, otherwise derived from expertise. */
export function mentorCategories(m: PlanMentor): Category[] {
  if (m.categories.length) return m.categories;
  return (Object.keys(coreSkills) as Category[]).filter((c) => coreSkills[c].some((s) => m.skills.includes(s)));
}

function expertise(m: PlanMentor, t: PlanTeam, related: Readonly<Record<string, string>>) {
  const reasons: string[] = [];
  let score = 0;
  if (t.category && mentorCategories(m).includes(t.category)) {
    score += 3;
    reasons.push(`Чиглэл таарна: ${categoryLabels[t.category]}`);
  }
  const lacking = missing(t);
  for (const s of ordered(m.skills)) {
    if (t.wanted.includes(s)) {
      score += 3;
      reasons.push(`Багт хэрэгтэй ${s} мэдлэгтэй`);
    } else if (lacking.includes(s)) {
      score += 1;
      reasons.push(`Багт дутуу ${s} мэдлэгтэй`);
    }
  }
  for (const w of t.wanted) {
    const near = related[w];
    if (near && !m.skills.includes(w) && m.skills.includes(near)) {
      score += 1;
      reasons.push(`${w}-тэй холбоотой ${near} мэдлэгтэй`);
    }
  }
  return { score, reasons };
}

/**
 * Deterministic mentor assignment. Pinned (manual or noted) assignments are kept and count towards load;
 * held teams are skipped. Each remaining team, in rank order, gets the eligible mentor with the best
 * expertise − 4·load (+1 to keep the current mentor), ties → lower load → mentor id. Max 2 teams per mentor and
 * at most 20 distinct mentors overall. Teams left without capacity are reported as uncovered.
 */
export function planMentors(input: {
  teams: readonly PlanTeam[];
  mentors: readonly PlanMentor[];
  maxLoad?: number;
  pool?: number;
  /** Optional related-skill map (organizer-approved skill order): wanted skill → related skill. */
  related?: Readonly<Record<string, string>>;
}): MentorPlan {
  const related = input.related ?? {};
  const maxLoad = Math.min(input.maxLoad ?? MENTOR_TEAMS, MENTOR_TEAMS);
  const poolSize = Math.min(input.pool ?? MENTOR_POOL, MENTOR_POOL);
  const teams = input.teams.slice().sort((a, b) => a.rank - b.rank || cmp(a.id, b.id));
  const mentors = input.mentors.slice().sort((a, b) => cmp(a.id, b.id));
  const load: Record<string, number> = {};
  const pinned: MentorPlan['pinned'] = [];
  for (const t of teams)
    if (t.pinned && t.current) {
      load[t.current] = (load[t.current] ?? 0) + 1;
      pinned.push({ teamId: t.id, mentorId: t.current });
    }
  const used = new Set(Object.keys(load));
  const usable = mentors.filter((m) => {
    if (used.has(m.id)) return true;
    if (used.size >= poolSize) return false;
    used.add(m.id);
    return true;
  });
  const pairs: PlanPair[] = [];
  const uncovered: string[] = [];
  const held: string[] = [];
  for (const t of teams) {
    if (t.pinned && t.current) continue;
    if (t.hold) {
      held.push(t.id);
      continue;
    }
    let best: { m: PlanMentor; score: number; n: number; reasons: string[] } | null = null;
    for (const m of usable) {
      const n = load[m.id] ?? 0;
      if (n >= maxLoad) continue;
      const e = expertise(m, t, related);
      const score = e.score - 4 * n + (m.id === t.current ? 1 : 0);
      if (!best || score > best.score || (score === best.score && n < best.n)) best = { m, score, n, reasons: e.reasons };
    }
    if (!best) {
      uncovered.push(t.id);
      continue;
    }
    load[best.m.id] = best.n + 1;
    const reasons = [...best.reasons, `Ачаалал ${best.n}/${maxLoad} → ${best.n + 1}/${maxLoad}`];
    if (best.m.id === t.current) reasons.push('Одоогийн ментор хэвээр');
    if (!best.reasons.length) reasons.unshift('Чөлөөтэй ментор');
    pairs.push({ teamId: t.id, mentorId: best.m.id, score: best.score, load: best.n + 1, reasons, kept: best.m.id === t.current });
  }
  return { pairs, pinned, held, uncovered, load };
}
