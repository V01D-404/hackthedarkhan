// Event-day team formation engine. Pure and deterministic: the same pool always yields the same teams.
// Hard constraints (enforced here and again in the database transaction):
//   · only candidates the caller passes in (checked in, opted in, no confirmed team — filtered upstream)
//   · same category and same age cohort inside a team (safeguarding: no mixed minor/adult teams)
//   · team size 2…maxSize (never a team of one), every candidate in at most one team
// Soft goals (scored): complementary skills, experience balance, shared interests.
// An optional AI ranker may only choose BETWEEN partitions this engine produced — it can never create one.

export interface Candidate {
  id: string;
  track: string;
  ageBand: string;
  skills: string[];
  interests: string[];
  experience: 'first' | 'some' | 'experienced';
}

export interface ProposedTeam {
  track: string;
  ageBand: string;
  memberIds: string[];
  score: number; // 0–100
  reasons: { mn: string; en: string }[];
}

export interface Partition {
  teams: ProposedTeam[];
  total: number;
}

export interface MatchResult {
  cohorts: { key: string; track: string; ageBand: string; options: Partition[] }[];
  unmatched: { id: string; reason: 'cohort_too_small' }[];
}

/** Skill families a balanced team wants to cover. */
const FAMILY: Record<string, string> = {
  Frontend: 'build', Backend: 'build', Data: 'build', Testing: 'build', AI: 'ai',
  Design: 'design', '3D': 'design', Video: 'design',
  Hardware: 'hardware', Electronics: 'hardware',
  Business: 'business', Pitch: 'business', Research: 'business',
};
const FAMILY_LABEL: Record<string, { mn: string; en: string }> = {
  build: { mn: 'хөгжүүлэлт', en: 'building' },
  ai: { mn: 'AI', en: 'AI' },
  design: { mn: 'дизайн', en: 'design' },
  hardware: { mn: 'техник хангамж', en: 'hardware' },
  business: { mn: 'бизнес, илтгэл', en: 'business & pitching' },
};
const EXP = { first: 0, some: 1, experienced: 2 } as const;

const families = (c: Candidate) => new Set(c.skills.map((s) => FAMILY[s] ?? 'build'));

/** Score one team 0–100: family coverage (60), experience balance (25), shared interests (15). */
export function scoreTeam(members: Candidate[]): { score: number; reasons: ProposedTeam['reasons'] } {
  const covered = new Set<string>();
  members.forEach((m) => families(m).forEach((f) => covered.add(f)));
  const coverage = Math.min(1, covered.size / Math.min(4, members.length + 1));
  const exps = members.map((m) => EXP[m.experience]);
  const hasMentorish = exps.includes(2) || exps.includes(1);
  const spread = new Set(exps).size;
  const balance = (hasMentorish ? 0.6 : 0.2) + Math.min(0.4, (spread - 1) * 0.2);
  const interestCount = new Map<string, number>();
  members.forEach((m) => new Set(m.interests).forEach((i) => interestCount.set(i, (interestCount.get(i) ?? 0) + 1)));
  const shared = [...interestCount.entries()].filter(([, n]) => n >= 2).map(([i]) => i);
  const interest = Math.min(1, shared.length / 2);
  const score = Math.round(coverage * 60 + balance * 25 + interest * 15);
  const fam = [...covered].map((f) => FAMILY_LABEL[f] ?? { mn: f, en: f });
  const reasons: ProposedTeam['reasons'] = [
    { mn: `Ур чадварын хүрээ: ${fam.map((f) => f.mn).join(', ')}`, en: `Skills covered: ${fam.map((f) => f.en).join(', ')}` },
  ];
  if (hasMentorish && spread > 1) reasons.push({ mn: 'Туршлагатай болон шинэ оролцогч холилдсон', en: 'Mix of experienced and newer builders' });
  if (shared.length) reasons.push({ mn: `Нийтлэг сонирхол: ${shared.slice(0, 3).join(', ')}`, en: `Shared interests: ${shared.slice(0, 3).join(', ')}` });
  return { score, reasons };
}

/** Split n people into k = ceil(n / max) teams as evenly as possible; every size is ≥ 2 when n ≥ 2. */
export function teamSizes(n: number, max = 4): number[] {
  if (n < 2) return [];
  const k = Math.ceil(n / max);
  const base = Math.floor(n / k);
  const extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

// Small deterministic PRNG for alternative seedings (mulberry32).
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function partitionCohort(pool: Candidate[], max: number, seed: number): Partition {
  const sizes = teamSizes(pool.length, max);
  const rand = rng(seed);
  // Seed order: experienced first (spread across teams), ties broken deterministically.
  const order = [...pool].sort((a, b) => EXP[b.experience] - EXP[a.experience] || (seed ? rand() - 0.5 : a.id.localeCompare(b.id)));
  const groups: Candidate[][] = sizes.map(() => []);
  // 1) one anchor per team (snake over the most experienced)
  order.slice(0, sizes.length).forEach((c, i) => groups[i].push(c));
  // 2) greedy fill: each next person goes where they add the most score, respecting the size plan
  for (const c of order.slice(sizes.length)) {
    let best = -1;
    let bestGain = -Infinity;
    groups.forEach((g, i) => {
      if (g.length >= sizes[i]) return;
      const gain = scoreTeam([...g, c]).score - scoreTeam(g).score;
      if (gain > bestGain) {
        bestGain = gain;
        best = i;
      }
    });
    groups[best].push(c);
  }
  // 3) bounded local search: swap two people between teams when it raises the total
  const total = () => groups.reduce((sum, g) => sum + scoreTeam(g).score, 0);
  let current = total();
  for (let pass = 0; pass < 3; pass++) {
    let improved = false;
    for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++)
        for (let i = 0; i < groups[a].length; i++)
          for (let j = 0; j < groups[b].length; j++) {
            [groups[a][i], groups[b][j]] = [groups[b][j], groups[a][i]];
            const next = total();
            if (next > current) {
              current = next;
              improved = true;
            } else [groups[a][i], groups[b][j]] = [groups[b][j], groups[a][i]];
          }
    if (!improved) break;
  }
  const teams = groups.map((g) => {
    const { score, reasons } = scoreTeam(g);
    return { track: g[0].track, ageBand: g[0].ageBand, memberIds: g.map((m) => m.id).sort(), score, reasons };
  });
  return { teams, total: teams.reduce((s, t) => s + t.score, 0) };
}

/**
 * Propose teams for the whole pool. Returns up to `options` distinct valid partitions per cohort (best first);
 * the first option is the engine's own choice and is used whenever no AI ranker is configured.
 */
export function proposeTeams(pool: Candidate[], opts: { maxSize?: number; options?: number } = {}): MatchResult {
  const max = Math.min(4, Math.max(2, opts.maxSize ?? 4));
  const want = Math.max(1, Math.min(3, opts.options ?? 1));
  const seen = new Set<string>();
  const unique = pool.filter((c) => !seen.has(c.id) && seen.add(c.id));
  const byCohort = new Map<string, Candidate[]>();
  for (const c of unique) {
    const key = `${c.track}|${c.ageBand}`;
    byCohort.set(key, [...(byCohort.get(key) ?? []), c]);
  }
  const result: MatchResult = { cohorts: [], unmatched: [] };
  for (const [key, members] of [...byCohort.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (members.length < 2) {
      members.forEach((m) => result.unmatched.push({ id: m.id, reason: 'cohort_too_small' }));
      continue;
    }
    const options: Partition[] = [];
    const signatures = new Set<string>();
    for (let seed = 0; seed < want * 4 && options.length < want; seed++) {
      const p = partitionCohort(members, max, seed);
      const sig = p.teams.map((t) => t.memberIds.join(',')).sort().join('|');
      if (!signatures.has(sig)) {
        signatures.add(sig);
        options.push(p);
      }
    }
    options.sort((a, b) => b.total - a.total);
    const [track, ageBand] = key.split('|');
    result.cohorts.push({ key, track, ageBand, options });
  }
  return result;
}

/** Re-check every hard constraint on a set of teams (used after manual edits and before finalizing). */
export function validateTeams(teams: { memberIds: string[] }[], byId: Map<string, Candidate>, maxSize = 4): string | null {
  const used = new Set<string>();
  for (const t of teams) {
    if (t.memberIds.length < 2 || t.memberIds.length > maxSize) return 'size';
    const first = byId.get(t.memberIds[0]);
    for (const id of t.memberIds) {
      const c = byId.get(id);
      if (!c) return 'not_in_pool';
      if (used.has(id)) return 'duplicate';
      used.add(id);
      if (c.track !== first?.track) return 'track';
      if (c.ageBand !== first?.ageBand) return 'age_cohort';
    }
  }
  return null;
}
