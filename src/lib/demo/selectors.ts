// Pure derived selectors. Every count shown in the UI is computed here from ONE state object.
import { CATEGORIES, EVENT, RUBRIC, RUBRIC_TOTAL } from './config';
import { both, l, per, pick, type Text } from '@/lib/i18n/core';
import type { Affiliation, AgeBand, Applicant, CategoryId, DemoState, Project, Score, Skill, Team } from './types';

export const byId = <T extends { id: string }>(list: T[], id: string | null | undefined) => (id ? list.find((x) => x.id === id) ?? null : null);

export const currentApplicant = (s: DemoState) => byId(s.applicants, s.currentApplicantId);
export const teamOf = (s: DemoState, a: Applicant | null): Team | null => (a?.teamId ? byId(s.teams, a.teamId) : null);
export const membersOf = (s: DemoState, t: Team | null): Applicant[] =>
  t ? t.memberIds.map((id) => byId(s.applicants, id)).filter((x): x is Applicant => !!x) : [];
export const pendingInvites = (s: DemoState, teamId: string | null | undefined) =>
  teamId ? s.invites.filter((i) => i.teamId === teamId && i.status === 'pending') : [];
export const seatsUsed = (s: DemoState, t: Team) => t.memberIds.length + pendingInvites(s, t.id).length;
export const projectOfTeam = (s: DemoState, teamId: string | null | undefined) => (teamId ? s.projects.find((p) => p.teamId === teamId) ?? null : null);

export interface Suggestion {
  applicant: Applicant;
  newSkills: Skill[];
  sameCategory: boolean;
  score: number;
}

/**
 * Deterministic, explainable teammate suggestions.
 * Only explicit opt-in builders, same age band, not already in a team, not dismissed.
 * Score = 2 × (skills the team is missing) + 1 if same category. Ties: display name.
 */
export function suggestions(s: DemoState, me: Applicant): Suggestion[] {
  const team = teamOf(s, me);
  const coverage = new Set<Skill>(team ? membersOf(s, team).flatMap((m) => m.skills) : me.skills);
  const category = team?.category ?? me.category;
  return s.applicants
    .filter(
      (a) =>
        a.id !== me.id &&
        a.openToTeam &&
        a.status === 'accepted' &&
        !a.teamId &&
        a.ageBand === me.ageBand &&
        !s.dismissedSuggestions.includes(a.id),
    )
    .map((a) => {
      const newSkills = a.skills.filter((k) => !coverage.has(k));
      const sameCategory = a.category === category;
      return { applicant: a, newSkills, sameCategory, score: newSkills.length * 2 + (sameCategory ? 1 : 0) };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || x.applicant.displayName.localeCompare(y.applicant.displayName));
}

/** Opt-in builders available to browse (any age band) — cross-band ones are shown but not invitable. */
export const openBuilders = (s: DemoState, me: Applicant) =>
  s.applicants.filter((a) => a.id !== me.id && a.openToTeam && a.status === 'accepted' && !a.teamId);

export const joinableTeams = (s: DemoState, me: Applicant) =>
  s.teams.filter((t) => t.ageBand === me.ageBand && seatsUsed(s, t) < EVENT.maxTeamSize && !t.memberIds.includes(me.id));

// ---------- check-in / ops ----------
export function opsCounts(s: DemoState) {
  const accepted = s.applicants.filter((a) => a.status === 'accepted');
  const checkedIn = accepted.filter((a) => a.checkIn.checkedInAt);
  const onSite = checkedIn.filter((a) => !a.checkIn.checkedOutAt);
  return {
    demoApplications: s.applicants.length,
    accepted: accepted.length,
    waitlist: s.applicants.filter((a) => a.status === 'waitlist').length,
    review: s.applicants.filter((a) => a.status === 'review').length,
    checkedIn: checkedIn.length,
    onSite: onSite.length,
    checkedOut: checkedIn.filter((a) => a.checkIn.checkedOutAt).length,
    merch: s.applicants.filter((a) => a.checkIn.merch).length,
    lunch: s.applicants.filter((a) => a.checkIn.lunch).length,
    dinner: s.applicants.filter((a) => a.checkIn.dinner).length,
    teams: s.teams.length,
    fullTeams: s.teams.filter((t) => t.memberIds.length >= EVENT.maxTeamSize).length,
    projectsSubmitted: s.projects.filter((p) => p.status === 'submitted').length,
    projectsDraft: s.projects.filter((p) => p.status === 'draft').length,
  };
}

export function categoryDistribution(s: DemoState) {
  return CATEGORIES.map((c) => {
    const people = s.applicants.filter((a) => a.category === c.id && a.status === 'accepted').length;
    return { ...c, people, pct: Math.min(100, Math.round((people / c.proposedSeats) * 100)) };
  });
}

export function categorySeatsUsed(s: DemoState, id: CategoryId) {
  return s.applicants.filter((a) => a.category === id && a.status === 'accepted').length;
}

export function mix<K extends string>(s: DemoState, key: (a: Applicant) => K, keys: K[]) {
  const total = s.applicants.length || 1;
  return keys.map((k) => {
    const n = s.applicants.filter((a) => key(a) === k).length;
    return { key: k, n, pct: Math.round((n / total) * 100) };
  });
}
export const affiliationMix = (s: DemoState) => mix<Affiliation>(s, (a) => a.affiliation, ['school', 'university', 'province', 'independent']);
export const ageMix = (s: DemoState) => mix<AgeBand>(s, (a) => a.ageBand, ['Junior', 'Youth', 'Open']);

// ---------- equipment ----------
export function equipmentStock(s: DemoState) {
  return s.equipment.map((e) => {
    const out = s.loans.filter((l) => l.itemId === e.id && !l.returnedAt).length;
    return { ...e, out, available: Math.max(0, e.total - e.outOfService - out) };
  });
}

// ---------- judging ----------
export const scoreTotal = (sc: Score | null | undefined) =>
  sc ? RUBRIC.reduce((sum, r) => sum + (sc.criteria[r.id] ?? 0), 0) : 0;
export const scoreComplete = (sc: Score | null | undefined) => !!sc && RUBRIC.every((r) => sc.criteria[r.id] !== null);
export const scoreFor = (s: DemoState, projectId: string, judgeId: string) => s.scores.find((x) => x.projectId === projectId && x.judgeId === judgeId) ?? null;

export function judgeQueue(s: DemoState, judgeId: string) {
  return s.assignments
    .filter((a) => a.judgeId === judgeId)
    .map((a) => {
      const project = byId(s.projects, a.projectId) as Project;
      const score = scoreFor(s, a.projectId, judgeId);
      const state: 'recused' | 'conflict' | 'locked' | 'draft' | 'todo' =
        a.status === 'recused' ? 'recused' : a.conflict ? 'conflict' : score?.status === 'locked' ? 'locked' : score && Object.values(score.criteria).some((v) => v !== null) ? 'draft' : 'todo';
      return { assignment: a, project, score, state };
    })
    .filter((x) => x.project && x.project.status === 'submitted');
}

export function judgingProgress(s: DemoState) {
  const active = s.assignments.filter((a) => a.status === 'open' && !a.conflict && byId(s.projects, a.projectId)?.status === 'submitted');
  const locked = active.filter((a) => scoreFor(s, a.projectId, a.judgeId)?.status === 'locked').length;
  const conflicts = s.assignments.filter((a) => a.conflict && a.status === 'open').length;
  const recused = s.assignments.filter((a) => a.status === 'recused').length;
  return { total: active.length, locked, pct: active.length ? Math.round((locked / active.length) * 100) : 0, conflicts, recused };
}

/** Average of LOCKED human scores only. AI simulation is never part of this. */
export function projectResult(s: DemoState, projectId: string) {
  const locked = s.scores.filter((x) => x.projectId === projectId && x.status === 'locked');
  const avg = locked.length ? Math.round((locked.reduce((a, x) => a + scoreTotal(x), 0) / locked.length) * 10) / 10 : null;
  return { lockedCount: locked.length, average: avg };
}

export function categoryLeaders(s: DemoState) {
  return CATEGORIES.map((c) => {
    const ranked = s.projects
      .filter((p) => p.category === c.id && p.status === 'submitted')
      .map((p) => ({ project: p, ...projectResult(s, p.id) }))
      .filter((r) => r.lockedCount >= 2 && r.average !== null)
      .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
    return { category: c, leader: ranked[0] ?? null };
  });
}

/** Deterministic, explainable "AI technical analysis" — DEMO SIMULATION. Contributes 0 points. */
export function simulatedAnalysis(p: Project): { checks: { label: Text; result: Text; detail: Text }[]; pointsContributed: 0; label: Text } {
  const isCode = p.kind !== 'physical';
  const evidenceLen = per((lang) => String(pick(p.evidence, lang).trim().length));
  const checks = [
    {
      label: l('Нотолгооны тайлбар', 'Evidence description'),
      result: pick(p.evidence, 'mn').trim().length >= 40 ? l('Дэлгэрэнгүй', 'Detailed') : l('Товч', 'Brief'),
      detail: l(`${evidenceLen.mn} тэмдэгт; шүүгч биечлэн шалгана.`, `${evidenceLen.en} characters; the judge checks in person.`),
    },
    {
      label: isCode ? l('Кодын холбоос', 'Code link') : l('Биет прототип', 'Physical prototype'),
      result: isCode ? (p.repoUrl || p.demoUrl ? l('Холбоос байгаа', 'Link provided') : l('Холбоосгүй', 'No link')) : l('Код шаардлагагүй', 'No code required'),
      detail: isCode ? l('Холбоосыг ажиллуулахгүй — зөвхөн формат шалгав.', 'Links are never opened — format checked only.') : l('Кодгүй төсөл адил эрхтэй.', 'Projects without code have equal standing.'),
    },
    {
      label: l('AI ашиглалтын мэдүүлэг', 'AI use disclosure'),
      result: p.aiUse === 'none' ? l('Ашиглаагүй', 'Not used') : p.aiUse === 'assist' ? l('Туслах байдлаар', 'As an assistant') : l('Их хэмжээгээр', 'Significantly'),
      detail: pick(p.aiDetail, 'mn') ? both(p.aiDetail) : l('Нэмэлт тайлбаргүй.', 'No further detail.'),
    },
    {
      label: l('Өмнөх ажил', 'Prior work'),
      result: p.priorWork ? l('Мэдүүлсэн', 'Declared') : l('Мэдүүлээгүй', 'None declared'),
      detail: p.priorWork ? both(p.priorWorkDetail) : l('Hackathon өдөр эхэлсэн гэж мэдүүлсэн.', 'Declared as started on hackathon day.'),
    },
  ];
  return { checks, pointsContributed: 0 as const, label: l('DEMO симуляц — оноонд нөлөөлөхгүй', 'DEMO simulation — does not affect scores') };
}

// ---------- builder readiness (Closure: the whole journey is legible from partial progress) ----------
export function readiness(s: DemoState, me: Applicant | null, live = false) {
  const team = teamOf(s, me);
  const project = projectOfTeam(s, team?.id);
  return [
    { id: 'apply', label: live ? l('Бүртгэл баталгаажсан', 'Registered') : l('Бүртгэлийн загвар илгээсэн', 'Sent the application mock-up'), done: live ? me?.status === 'accepted' : !!me, href: '/apply' },
    { id: 'team', label: l('Багтай болсон', 'Joined a team'), done: !!team, href: '/builder/team' },
    { id: 'checkin', label: l('QR check-in хийсэн', 'Checked in with QR'), done: !!me?.checkIn.checkedInAt, href: live ? '/builder#ticket' : '/crew/check-in' },
    { id: 'merch', label: l('Merch авсан', 'Received merch'), done: !!me?.checkIn.merch, href: live ? '/builder#ticket' : '/crew/check-in' },
    { id: 'submit', label: l('Төсөл илгээсэн', 'Submitted a project'), done: project?.status === 'submitted', href: '/builder/submit' },
  ];
}

export const capacityPct = (n: number) => Math.min(100, Math.round((n / EVENT.targetBase) * 100));
export { RUBRIC_TOTAL };
