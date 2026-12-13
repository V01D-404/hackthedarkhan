// Pure ranking rules for HTD 2027 judging (official §11.1). No database access; shared by publication and previews.
import { CONTRIBUTION, FUNCTIONALITY, type ScoreScale } from '@/lib/darkhan-judging';
import { projectCategories, type Award, type Criterion, type ProjectCategory, type PublishedRank } from '@/lib/os-contract';

/** Sums over the valid (confirmed) evaluations of one project. `total` is in tenths of a point. */
export type Tally = {
  projectId: string; title: string; team?: string; category?: ProjectCategory | null;
  n: number; total: number; contribution: number; functionality: number;
};
export type TieDecision = { groupKey: string; ordered: string[] };

/** One evaluation in tenths of a point (0..1000) for either scale. */
export function evaluationTenths(scale: ScoreScale, criteria: Criterion[], values: Record<string, number>) {
  return criteria.reduce((sum, c) => sum + (values[c.key] ?? 0) * (scale === 'points' ? 10 : c.weight), 0);
}

/** Sums one project's valid evaluations into a tally. */
export function tally(
  base: Omit<Tally, 'n' | 'total' | 'contribution' | 'functionality'>,
  scale: ScoreScale, criteria: Criterion[], evaluations: Record<string, number>[],
): Tally {
  const sum = (key?: string) => evaluations.reduce((n, v) => n + (key ? (v[key] ?? 0) : 0), 0);
  return {
    ...base, n: evaluations.length,
    total: evaluations.reduce((n, v) => n + evaluationTenths(scale, criteria, v), 0),
    contribution: sum(criteria[CONTRIBUTION]?.key), functionality: sum(criteria[FUNCTIONALITY]?.key),
  };
}

// Exact comparison of arithmetic means without rounding: a/an against b/bn. Positive when b ranks higher.
const higher = (a: number, an: number, b: number, bn: number) => b * an - a * bn;
/** Mean total, then mean student contribution, then mean functionality (all higher first). */
export function compareTallies(a: Tally, b: Tally) {
  return higher(a.total, a.n, b.total, b.n) || higher(a.contribution, a.n, b.contribution, b.n)
    || higher(a.functionality, a.n, b.functionality, b.n);
}
export const groupKey = (ids: string[]) => [...ids].sort().join(',');
/** Mean in hundredths of a point (the stored, staff-only `score`). */
export const scoreOf = (t: Pick<Tally, 'total' | 'n'>) => (t.n ? Math.round((t.total * 10) / t.n) : 0);

/**
 * Orders tallies by the official rule. Projects still equal after both tie-breaks keep the same rank unless a
 * recorded decision covers exactly that group; such groups are returned as `unresolved`.
 */
export function rankTallies(tallies: Tally[], decisions: TieDecision[]) {
  const sorted = [...tallies].filter((t) => t.n > 0).sort((a, b) => compareTallies(a, b) || a.projectId.localeCompare(b.projectId));
  const groups: Tally[][] = [];
  for (const t of sorted) {
    const last = groups.at(-1);
    if (last && compareTallies(last[0], t) === 0) last.push(t);
    else groups.push([t]);
  }
  const ranks: PublishedRank[] = [];
  const unresolved: string[][] = [];
  let position = 1;
  for (const group of groups) {
    let members = group;
    let shared = false;
    if (group.length > 1) {
      const decision = decisions.find((d) => d.groupKey === groupKey(group.map((t) => t.projectId)));
      if (decision && decision.ordered.length === group.length && decision.ordered.every((id) => group.some((t) => t.projectId === id))) {
        members = decision.ordered.map((id) => group.find((t) => t.projectId === id)!);
      } else {
        shared = true;
        unresolved.push(group.map((t) => t.projectId));
      }
    }
    members.forEach((t, i) => {
      const { projectId, title, team, category } = t;
      ranks.push({ team, category, projectId, title, rank: shared ? position : position + i, score: scoreOf(t), evaluations: t.n });
    });
    position += group.length;
  }
  return { ranks, unresolved };
}

/**
 * Unresolved ties that change who is selected: a finalist cut-off within a category (EXPO), or the grand prize /
 * a category prize (final). Ties that do not change the selection may share a rank.
 */
export function blockingTies(
  unresolved: string[][], ranks: PublishedRank[], stage: 'expo' | 'final',
  picked: { projectId: string; award?: Award['award'] }[],
) {
  const categoryOf = new Map(ranks.map((r) => [r.projectId, r.category ?? null]));
  const chosen = new Set(picked.map((p) => p.projectId));
  return unresolved.filter((group) => {
    if (stage === 'expo') {
      return projectCategories.some((c) => {
        const inCategory = group.filter((id) => categoryOf.get(id) === c);
        const selected = inCategory.filter((id) => chosen.has(id)).length;
        return selected > 0 && selected < inCategory.length;
      });
    }
    const grand = picked.find((p) => p.award === 'grand')?.projectId;
    return picked.some((p) => {
      if (!group.includes(p.projectId)) return false;
      if (p.award === 'grand') return true;
      return group.some((id) => id !== p.projectId && id !== grand && categoryOf.get(id) === p.award);
    });
  });
}
