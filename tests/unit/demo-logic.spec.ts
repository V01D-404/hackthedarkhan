// Pure logic tests for the demo store (no browser needed).
import { expect, test } from '@playwright/test';
import { RUBRIC } from '../../src/lib/demo/config';
import { createSeed, DEMO_APPLICANT, isValidState } from '../../src/lib/demo/seed';
import { categoryDistribution, judgingProgress, opsCounts, scoreTotal, simulatedAnalysis, suggestions } from '../../src/lib/demo/selectors';
import * as T from '../../src/lib/demo/transitions';
import type { DemoState, Outcome, ProjectDraft } from '../../src/lib/demo/types';
import { isL, pick } from '../../src/lib/i18n/core';

const APP: T.ApplicationInput = {
  displayName: 'Builder A',
  ageBand: 'Youth',
  experience: 'some',
  skills: ['Frontend', 'Design'],
  category: 'digital',
  affiliation: 'school',
  teamPreference: 'find-team',
  openToTeam: true,
  consentExample: true,
  guardianExample: true,
};

const must = (o: Outcome) => {
  expect(o.ok, pick(o.message, 'en')).toBe(true);
  return o.state;
};

function withTeam(): DemoState {
  let s = must(T.submitApplication(createSeed(), APP));
  s = must(T.createTeam(s, 'Шинэ Гэрэл'));
  return s;
}

test('seed is deterministic and valid', () => {
  expect(JSON.stringify(createSeed())).toBe(JSON.stringify(createSeed()));
  expect(isValidState(createSeed())).toBe(true);
  expect(isValidState({ version: 1 })).toBe(false);
  expect(isValidState(null)).toBe(false);
});

test('tokens are opaque and unique', () => {
  const s = must(T.submitApplication(createSeed(), APP));
  const tokens = s.applicants.map((a) => a.ticketToken);
  expect(new Set(tokens).size).toBe(tokens.length);
  for (const a of s.applicants) {
    expect(a.ticketToken).toMatch(/^HTD-DEMO-[0-9A-F]{4}$/);
    // Opaque: no name, label or id fragments — only the fixed prefix + 4 hex chars.
    expect(a.ticketToken.toLowerCase()).not.toContain('builder');
    expect(a.ticketToken).not.toContain(a.id);
  }
  expect(s.applicants.find((a) => a.id === DEMO_APPLICANT.id)?.ticketToken).toBe('HTD-DEMO-A7F2');
});

test('application validation requires example consents for minors', () => {
  expect(Object.keys(T.validateApplication({ ...APP, guardianExample: false }))).toContain('guardianExample');
  expect(Object.keys(T.validateApplication({ ...APP, ageBand: 'Open', guardianExample: false }))).not.toContain('guardianExample');
  expect(T.submitApplication(createSeed(), { ...APP, skills: [] }).ok).toBe(false);
});

test('suggestions are opt-in, same age band and explainable', () => {
  const s = withTeam();
  const me = s.applicants.find((a) => a.id === DEMO_APPLICANT.id)!;
  const recs = suggestions(s, me);
  expect(recs.length).toBeGreaterThan(0);
  for (const r of recs) {
    expect(r.applicant.ageBand).toBe('Youth');
    expect(r.applicant.openToTeam).toBe(true);
    expect(r.score).toBe(r.newSkills.length * 2 + (r.sameCategory ? 1 : 0));
  }
  expect(recs.map((r) => r.applicant.displayName)).not.toContain('Builder E'); // Open band
  expect(recs.map((r) => r.applicant.displayName)).not.toContain('Builder J'); // not opted in
});

test('team cap of 4 and age-band safeguard are enforced', () => {
  let s = withTeam();
  for (const id of ['seed-b', 'seed-c', 'seed-d']) s = must(T.inviteBuilder(s, id));
  const fifth = T.inviteBuilder(s, 'seed-f');
  expect(fifth.ok).toBe(false);
  expect(pick(fifth.message, 'mn')).toContain('4');
  expect(pick(fifth.message, 'en')).toContain('4-person limit');
  expect(T.inviteBuilder(s, 'seed-e').ok).toBe(false); // cross-band (Open)

  const [b, c] = s.invites;
  s = must(T.respondInvite(s, b.id, true));
  s = must(T.respondInvite(s, c.id, false));
  expect(s.teams.find((t) => t.name === 'Шинэ Гэрэл')!.memberIds).toEqual(['demo-001', 'seed-b']);
  s = must(T.inviteBuilder(s, 'seed-f')); // seat freed by the decline
  expect(T.inviteBuilder(s, 'seed-g').ok).toBe(false); // Junior → rejected
});

test('check-in: success, duplicate, invalid, checkout, merch', () => {
  let s = must(T.submitApplication(createSeed(), APP));
  expect(T.checkIn(s, 'nonsense').ok).toBe(false);
  expect(T.checkIn(s, 'HTD-DEMO-0000').ok).toBe(false);
  expect(T.setFulfillment(s, 'demo-001', 'merch', true).ok).toBe(false); // not checked in yet
  const before = opsCounts(s).checkedIn;
  s = must(T.checkIn(s, ' htd-demo-a7f2 '));
  expect(opsCounts(s).checkedIn).toBe(before + 1);
  const dup = T.checkIn(s, 'HTD-DEMO-A7F2');
  expect(dup.ok).toBe(false);
  expect(dup.state.log[0].kind).toBe('duplicate');
  s = must(T.setFulfillment(s, 'demo-001', 'merch', true));
  s = must(T.checkOut(s, 'demo-001'));
  expect(opsCounts(s).checkedOut).toBe(1);
  expect(T.checkIn(s, 'HTD-DEMO-A7F2').ok).toBe(false);
});

const physical: ProjectDraft = {
  title: 'Бээлий',
  category: 'engineering',
  kind: 'physical',
  problem: 'Хүйтэнд хөлдөх эрсдэл их байдаг асуудал.',
  solution: 'Мэдрэгчтэй бээлийн аюулгүй загвар хийсэн.',
  evidence: 'Гурван туршилтын хэмжилт, загварын зураг.',
  repoUrl: '',
  demoUrl: '',
  mockFiles: [],
  aiUse: 'none',
  aiDetail: '',
  priorWork: false,
  priorWorkDetail: '',
};

test('submissions: physical needs no repo, software needs a link, deadline lock blocks', () => {
  let s = withTeam();
  expect(T.validateProject(physical)).toEqual({});
  expect(Object.keys(T.validateProject({ ...physical, kind: 'software' }))).toContain('repoUrl');
  expect(Object.keys(T.validateProject({ ...physical, kind: 'software', repoUrl: 'ftp://x' }))).toContain('repoUrl');
  expect(T.validateProject({ ...physical, kind: 'software', repoUrl: 'https://example.org/x' })).toEqual({});

  const locked = must(T.setSubmissionsLocked(s, true));
  expect(T.submitProject(locked, physical).ok).toBe(false);
  expect(T.saveDraft(locked, physical).ok).toBe(false);

  s = must(T.submitProject(s, physical));
  const p = s.projects.find((x) => x.origin === 'session')!;
  expect(p.status).toBe('submitted');
  expect(s.assignments.filter((a) => a.projectId === p.id).length).toBe(2); // two human reviewers
});

test('judging: maxima, computed total, lock, recusal, audited unlock, AI contributes 0', () => {
  let s = createSeed();
  const pid = 'proj-03';
  const jid = 'judge-02';
  expect(T.setCriterion(s, pid, jid, 'prototype', 31).ok).toBe(false);
  expect(T.setCriterion(s, pid, jid, 'demo', -1).ok).toBe(false);
  expect(T.setCriterion(s, pid, jid, 'demo', 2.5).ok).toBe(false);
  const values = [30, 25, 20, 15, 10];
  RUBRIC.forEach((r, i) => (s = must(T.setCriterion(s, pid, jid, r.id, values[i]))));
  expect(T.lockScore(s, pid, jid).ok).toBe(false); // note required
  s = must(T.setScoreNote(s, pid, jid, 'Маш сайн нотолгоотой төсөл.'));
  s = must(T.lockScore(s, pid, jid));
  const sc = s.scores.find((x) => x.projectId === pid && x.judgeId === jid)!;
  expect(scoreTotal(sc)).toBe(100);
  expect(T.setCriterion(s, pid, jid, 'demo', 1).ok).toBe(false); // no silent change
  expect(T.unlockScore(s, sc.id, 'short').ok).toBe(false);
  const un = must(T.unlockScore(s, sc.id, 'Шүүгч алдаатай оруулсан тул'));
  expect(un.log[0].kind).toBe('unlock');

  // Conflict cannot be scored; recusal reassigns.
  expect(T.setCriterion(s, 'proj-05', 'judge-01', 'demo', 5).ok).toBe(false);
  s = must(T.recuse(s, 'proj-05:judge-01'));
  expect(s.assignments.some((a) => a.projectId === 'proj-05' && a.judgeId === 'judge-02')).toBe(true);

  expect(simulatedAnalysis(s.projects[0]).pointsContributed).toBe(0);
});

test('organizer metrics derive from state', () => {
  let s = createSeed();
  const c0 = opsCounts(s);
  expect(c0.demoApplications).toBe(s.applicants.length);
  s = must(T.submitApplication(s, APP));
  expect(opsCounts(s).demoApplications).toBe(c0.demoApplications + 1);
  expect(categoryDistribution(s).find((c) => c.id === 'digital')!.people).toBe(categoryDistribution(createSeed()).find((c) => c.id === 'digital')!.people + 1);
  const jp = judgingProgress(s);
  expect(jp.locked).toBeLessThanOrEqual(jp.total);
});

test('feedback and log messages are bilingual (MN + EN)', () => {
  const s = createSeed();
  const outcomes = [
    T.checkIn(s, 'nope'),
    T.checkIn(s, 'HTD-DEMO-0000'),
    T.createTeam(s, 'X'),
    T.submitApplication(s, { ...APP, skills: [] }),
    T.setCriterion(s, 'proj-03', 'judge-02', 'prototype', 99),
    T.lockScore(s, 'proj-03', 'judge-02'),
    T.unlockScore(s, 'proj-02:judge-02', 'x'),
    T.submitApplication(s, APP),
  ];
  for (const o of outcomes) {
    expect(isL(o.message), JSON.stringify(o.message)).toBe(true);
    const m = o.message as { mn: string; en: string };
    expect(m.mn.length).toBeGreaterThan(0);
    expect(m.en.length).toBeGreaterThan(0);
    expect(m.en).not.toMatch(/[Ѐ-ӿ]/);
  }
  // New log entries carry both languages too; seed entries and seed content are bilingual.
  const after = T.checkIn(s, 'nope').state;
  expect(isL(after.log[0].message)).toBe(true);
  expect(s.log.every((e) => isL(e.message))).toBe(true);
  expect(s.projects.every((p) => isL(p.title) && isL(p.solution))).toBe(true);
  // A name typed by the presenter stays exactly as typed.
  const typed = T.createTeam(T.submitApplication(s, APP).state, 'Custom Team').state;
  expect(typed.teams.some((t) => t.name === 'Custom Team')).toBe(true);
});
