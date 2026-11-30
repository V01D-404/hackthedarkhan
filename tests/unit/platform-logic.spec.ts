// Pure logic: event-day team formation engine, TOTP, AI-review input filtering and redaction.
import { expect, test } from '@playwright/test';
import { proposeTeams, scoreTeam, teamSizes, validateTeams, type Candidate } from '../../src/lib/matching';
import { allowedPath, parseGithub, redact } from '../../src/server/ai-review';
import { base32Decode, base32Encode, totpAt, verifyTotp } from '../../src/server/auth/totp';
import { detailSchema } from '../../src/lib/registration';

const c = (id: string, over: Partial<Candidate> = {}): Candidate => ({ id, track: 'digital', ageBand: 'Open', skills: ['Frontend'], interests: [], experience: 'some', ...over });

test('team sizes never leave anyone alone and never exceed four', () => {
  expect(teamSizes(1)).toEqual([]);
  expect(teamSizes(2)).toEqual([2]);
  expect(teamSizes(5)).toEqual([3, 2]);
  expect(teamSizes(9)).toEqual([3, 3, 3]);
  for (let n = 2; n <= 40; n++) {
    const sizes = teamSizes(n);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(n);
    expect(sizes.every((s) => s >= 2 && s <= 4)).toBe(true);
  }
});

test('hard constraints: same category and age cohort, no duplicates, deterministic', () => {
  const pool = [
    c('a1', { skills: ['Backend'], experience: 'experienced' }), c('a2', { skills: ['Design'] }), c('a3', { skills: ['Pitch'], experience: 'first' }),
    c('a4', { skills: ['AI'] }), c('a5', { skills: ['Hardware'] }),
    c('y1', { ageBand: 'Youth' }), c('y2', { ageBand: 'Youth', skills: ['Design'] }),
    c('e1', { track: 'engineering' }), // alone in its cohort
    c('a1'), // duplicate id is ignored
  ];
  const r1 = proposeTeams(pool);
  const r2 = proposeTeams(pool);
  expect(r1).toEqual(r2);
  expect(r1.unmatched).toEqual([{ id: 'e1', reason: 'cohort_too_small' }]);
  const byId = new Map(pool.map((x) => [x.id, x]));
  const teams = r1.cohorts.flatMap((co) => co.options[0].teams);
  expect(validateTeams(teams, byId)).toBeNull();
  const all = teams.flatMap((t) => t.memberIds);
  expect(new Set(all).size).toBe(all.length);
  expect(all.sort()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'y1', 'y2']);
  expect(teams.find((t) => t.memberIds.includes('y1'))!.memberIds.every((id) => id.startsWith('y'))).toBe(true);
  // Mixed cohorts are rejected by the validator used after manual edits.
  expect(validateTeams([{ memberIds: ['a1', 'y1'] }], byId)).toBe('age_cohort');
  expect(validateTeams([{ memberIds: ['a1', 'e1'] }], byId)).toBe('track');
  expect(validateTeams([{ memberIds: ['a1'] }], byId)).toBe('size');
  expect(validateTeams([{ memberIds: ['a1', 'a2'] }, { memberIds: ['a2', 'a3'] }], byId)).toBe('duplicate');
});

test('complementary skills score higher than duplicates; alternative options are distinct', () => {
  expect(scoreTeam([c('1', { skills: ['Backend'] }), c('2', { skills: ['Design'] }), c('3', { skills: ['Pitch'] })]).score)
    .toBeGreaterThan(scoreTeam([c('1', { skills: ['Backend'] }), c('2', { skills: ['Backend'] }), c('3', { skills: ['Backend'] })]).score);
  const pool = Array.from({ length: 12 }, (_, i) => c(`p${i}`, { skills: [['Backend', 'Design', 'Pitch', 'AI', 'Hardware'][i % 5]], experience: (['first', 'some', 'experienced'] as const)[i % 3] }));
  const r = proposeTeams(pool, { options: 3 });
  const sigs = r.cohorts[0].options.map((o) => o.teams.map((t) => t.memberIds.join(',')).sort().join('|'));
  expect(new Set(sigs).size).toBe(sigs.length);
  expect(r.cohorts[0].options[0].total).toBeGreaterThanOrEqual(r.cohorts[0].options.at(-1)!.total);
});

test('TOTP matches the RFC 6238 test vector and tolerates one step of drift', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  // RFC 6238 SHA-1 vector at T=59s → 94287082 (8 digits) → last 6 digits 287082.
  expect(totpAt(secret, 1)).toBe('287082');
  const now = 1_700_000_000_000;
  const code = totpAt(secret, Math.floor(now / 30_000));
  expect(verifyTotp(secret, code, now)).toBe(true);
  expect(verifyTotp(secret, code, now + 30_000)).toBe(true);
  expect(verifyTotp(secret, code, now + 120_000)).toBe(false);
  expect(verifyTotp(secret, 'abcdef', now)).toBe(false);
});

test('AI review never sends secrets, lockfiles, binaries or personal contact data', () => {
  for (const bad of ['.env', '.env.local', 'config/.env.production', 'keys/server.pem', 'id_rsa', 'secrets.json', 'src/private/key.ts', 'package-lock.json', 'node_modules/x/index.js', 'dist/app.js', 'db.sqlite'])
    expect(allowedPath(bad), bad).toBe(false);
  for (const good of ['README.md', 'src/app.ts', 'firmware/main.ino', 'tests/app.test.py', 'package.json', 'docs/architecture.md', '.github/workflows/ci.yml'])
    expect(allowedPath(good), good).toBe(true);
  const text = redact('const key = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz"; password: hunter2hunter; db=postgres://u:p@h/db mail me@example.com +976 9911 2233\n-----BEGIN PRIVATE KEY-----\nMIIE\n-----END PRIVATE KEY-----');
  for (const leak of ['sk-ant', 'hunter2', 'u:p@h', 'me@example.com', '9911', 'MIIE']) expect(text).not.toContain(leak);
  expect(parseGithub('https://github.com/team/project')).toEqual({ owner: 'team', repo: 'project' });
  expect(parseGithub('https://github.com/team/project.git')).toEqual({ owner: 'team', repo: 'project' });
  expect(parseGithub('https://evil.com/github.com/a/b')).toBeNull();
  expect(parseGithub('http://github.com/a/b')).toBeNull();
});

test('registration detail: conditional fields and required notices', () => {
  const base = {
    legalName: 'Test Person', phone: '+976 99112233', education: 'university', organization: 'Test University', province: 'Darkhan-Uul',
    travel: 'local', foodPreference: 'standard', tshirtSize: 'M', crossBorderConsent: true, privacyConsent: true,
    emergencyName: 'Parent Name', emergencyPhone: '99001122', emergencyRelation: 'parent',
  };
  expect(detailSchema.safeParse(base).success).toBe(true);
  expect(detailSchema.safeParse({ ...base, travel: 'travelling' }).success).toBe(false); // transport needed
  expect(detailSchema.safeParse({ ...base, travel: 'travelling', transport: 'bus' }).success).toBe(true);
  expect(detailSchema.safeParse({ ...base, education: 'school' }).success).toBe(false); // grade needed
  expect(detailSchema.safeParse({ ...base, crossBorderConsent: false }).success).toBe(false);
  expect(detailSchema.safeParse({ ...base, phone: 'call me' }).success).toBe(false);
});
