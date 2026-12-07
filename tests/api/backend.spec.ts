// Backend integration tests against the real API + a real (in-memory) PostgreSQL engine.
// Focus: authorization, role escalation, IDOR, races (team cap, duplicate check-in), deadlines, lifecycle.
import { expect, test } from '@playwright/test';
import { LIVE_URL, TEST_ENV } from '../../playwright.config';
import { ADMIN, anon, appByName, DETAIL, FIX, lastMailLink, signIn } from './helpers';

test.describe.configure({ mode: 'serial' });

const TESTER = { email: 'tester.one@example.org', password: 'a-long-test-password', displayName: 'Tester One' };

test('health, anonymous state has no private data, anonymous actions are refused', async () => {
  const a = await anon();
  expect((await (await a.ctx.get('/api/health')).json()).ok).toBe(true);
  const st = await a.state();
  expect(st.user).toBeNull();
  expect(st.state.applicants).toEqual([]);
  expect(st.state.scores).toEqual([]);
  expect(st.state.log).toEqual([]);
  expect(st.extra.lifecycle).toBe('INTERNAL_TESTING'); // safe default
  expect((await a.act('checkIn', { token: 'HTD-AAAA-BBBB-CCCC' })).status).toBe(401);
  expect((await a.ctx.get('/api/admin/outbox')).status()).toBe(401);
});

test('security headers and cross-origin POST protection', async () => {
  const a = await anon();
  const res = await a.ctx.get('/api/health');
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
  expect(res.headers()['x-frame-options']).toBe('DENY');
  expect(res.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  const evil = await a.ctx.post('/api/auth/login', { data: { email: FIX('builder-b'), password: TEST_ENV.FIXTURE_PASSWORD }, headers: { origin: 'https://evil.example' } });
  expect(evil.status()).toBe(403);
  expect((await evil.json()).code).toBe('bad_origin');
});

test('open sign-up: no access code; verify by emailed link → signed in; unverified accounts cannot sign in', async () => {
  const a = await anon();
  const weak = await a.ctx.post('/api/auth/register', { data: { ...TESTER, password: 'short' } });
  expect(weak.status()).toBe(400);
  const ok = await a.ctx.post('/api/auth/register', { data: TESTER });
  expect(ok.status()).toBe(200);
  // The test server has no email provider: the reply says so instead of pretending the mail was delivered.
  expect((await ok.json()).delivery).toBe('none');
  // Same answer for an existing address (no account enumeration).
  const again = await a.ctx.post('/api/auth/register', { data: TESTER });
  expect(again.status()).toBe(200);
  // A stale access-code field is simply not part of the API any more.
  expect((await a.state()).extra.signup).toBeUndefined();

  // Unverified: the right password is not enough to sign in, and nothing protected is reachable.
  const early = await a.ctx.post('/api/auth/login', { data: { email: TESTER.email, password: TESTER.password } });
  expect(early.status()).toBe(403);
  expect((await early.json()).code).toBe('unverified');
  expect((await a.state()).user).toBeNull();
  expect((await a.act('submitApplication', { input: application('Open') })).status).toBe(401);

  // Resend is on a 60-second cooldown per address (it started when the first link was sent).
  const soon = await a.ctx.post('/api/auth/resend', { data: { email: TESTER.email } });
  expect(soon.status()).toBe(429);
  expect((await soon.json()).code).toBe('cooldown');
  // …and answers the same way for an address without an account.
  expect((await a.ctx.post('/api/auth/resend', { data: { email: 'nobody.here@example.org' } })).status()).toBe(200);
  expect((await a.ctx.post('/api/auth/resend', { data: { email: 'nobody.here@example.org' } })).status()).toBe(429);

  // Invalid link.
  const bogus = await a.ctx.post('/api/auth/verify', { data: { token: 'not-a-real-token-0123456789abcdef' } });
  expect(bogus.status()).toBe(400);
  expect((await bogus.json()).code).toBe('bad_token');

  // The emailed link activates the account and signs the person in.
  const token = await lastMailLink(TESTER.email);
  const verified = await a.ctx.post('/api/auth/verify', { data: { token } });
  expect(verified.status()).toBe(200);
  expect((await verified.json()).redirect).toBe('/builder');
  const me = (await a.state()).user;
  expect(me.emailVerified).toBe(true);
  expect(me.roles).toEqual(['applicant']); // an ordinary account: no organizer approval, no elevated role
  const reuse = await a.ctx.post('/api/auth/verify', { data: { token } });
  expect(reuse.status()).toBe(409); // single use
  expect((await reuse.json()).code).toBe('used_token');

  // From now on: normal sign-in.
  const session = await signIn(TESTER.email, TESTER.password);
  expect((await session.state()).user.emailVerified).toBe(true);
});

test('Google Sign-In is not offered without credentials and never falls back to anything else', async () => {
  const a = await anon();
  expect((await a.state()).extra.auth).toEqual({ google: false, email: false });
  const res = await a.ctx.get('/api/auth/google', { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toContain('/login?error=google_unavailable');
  const cb = await a.ctx.get('/api/auth/google-callback?code=x&state=y', { maxRedirects: 0 });
  expect(cb.headers().location).toContain('/login?error=google_unavailable');
});

const application = (ageBand: 'Open' | 'Youth') => ({
  ageBand,
  experience: 'some',
  skills: ['Frontend', 'Design'],
  category: 'digital',
  affiliation: 'independent',
  teamPreference: 'find-team',
  openToTeam: true,
  consentExample: true,
  guardianExample: ageBand !== 'Open',
  detail: DETAIL,
});

test('direct enrollment enforces capacity and returns the same ticket on concurrent retries', async () => {
  const me = await signIn(TESTER.email, TESTER.password);
  expect((await me.act('submitApplication', { input: { ...application('Open'), skills: [] } })).status).toBe(400);
  expect((await me.act('submitApplication', { input: application('Youth') })).status).toBe(400); // minor without guardian details
  const org = await signIn(FIX('organizer'));
  expect((await org.act('updateSettings', { capacity: 23 })).status).toBe(200);
  const full = await me.act('submitApplication', { input: application('Open') });
  expect(full.status).toBe(409);
  expect(full.body.code).toBe('full');
  expect((await org.act('updateSettings', { capacity: 80, trackCapacity: { digital: (await org.state()).extra.trackSeats.find((row: { id: string }) => row.id === 'digital').used, engineering: 24, open: 20 } })).status).toBe(200);
  expect((await me.act('submitApplication', { input: application('Open') })).body.code).toBe('full');
  expect((await org.act('updateSettings', { trackCapacity: { digital: 36, engineering: 24, open: 20 } })).status).toBe(200);
  const attempts = await Promise.all([me.act('submitApplication', { input: application('Open') }), me.act('submitApplication', { input: application('Open') })]);
  for (const attempt of attempts) expect(attempt.status, JSON.stringify(attempt.body.message)).toBe(200);
  const state = await me.state();
  const accepted = state.state.applicants.find((x: { id: string }) => x.id === state.state.currentApplicantId);
  expect(accepted.status).toBe('accepted');
  expect(accepted.ticketToken).toMatch(/^HTD-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  for (const attempt of attempts) {
    expect(attempt.body.state.applicants.find((x: { id: string }) => x.id === accepted.id).ticketToken).toBe(accepted.ticketToken);
  }
  expect(state.user.roles).toContain('builder');
});

test('role escalation attempts are refused on the server', async () => {
  const builder = await signIn(FIX('builder-k'));
  const me = (await builder.state()).user;
  for (const [type, payload] of [
    ['setRole', { userId: me.id, role: 'admin', grant: true }],
    ['setRole', { userId: me.id, role: 'organizer', grant: true }],
    ['setLifecycle', { to: 'REGISTRATION_OPEN' }],
    ['setResultsPublished', { published: true }],
    ['setSubmissionsLocked', { locked: true }],
    ['checkIn', { token: 'HTD-AAAA-BBBB-CCCC' }],
    ['unlockScore', { scoreId: 'x:y', reason: 'trying to tamper with a score' }],
    ['purgeFixtures', { confirm: 'DELETE FIXTURES' }],
    ['updateSettings', { capacity: 500 }],
  ] as const) {
    const r = await builder.act(type, payload);
    expect(r.status, type).toBe(403);
  }
  expect((await builder.act('noSuchAction')).status).toBe(400);
  expect((await builder.state()).user.roles).toEqual(expect.not.arrayContaining(['admin', 'organizer']));

  // Organizers manage crew/judges but cannot mint organizers or administrators.
  const org = await signIn(FIX('organizer'));
  const orgState = await org.state();
  const target = orgState.extra.users.find((u: { email: string }) => u.email === FIX('builder-k'));
  expect((await org.act('setRole', { userId: target.id, role: 'admin', grant: true })).status).toBe(403);
  expect((await org.act('setRole', { userId: target.id, role: 'organizer', grant: true })).status).toBe(403);
  expect((await org.act('setLifecycle', { to: 'CONCEPT' })).status).toBe(403);
  expect((await builder.ctx.get('/api/admin/outbox')).status()).toBe(403);
});

test('privacy: a builder only sees their own band, never tickets or scores of others', async () => {
  const k = await signIn(FIX('builder-k')); // Youth
  const st = (await k.state()).state;
  const names = st.applicants.map((a: { displayName: string }) => a.displayName);
  expect(names).toContain('Builder B'); // Youth, opted in, no team
  expect(names).not.toContain('Builder E'); // Open band
  expect(names).not.toContain('Builder G'); // Junior band — minors are not discoverable across bands
  expect(names).not.toContain('Builder J'); // did not opt in
  const others = st.applicants.filter((a: { id: string }) => a.id !== st.currentApplicantId);
  expect(others.every((a: { ticketToken: string }) => a.ticketToken === '')).toBe(true);
  expect(st.scores).toEqual([]);
  expect(st.log).toEqual([]);
  expect(JSON.stringify(st)).not.toContain('@'); // no email addresses anywhere in the read model
});

test('team cap of 4 holds under concurrent invites; only the invitee can answer (IDOR)', async () => {
  const k = await signIn(FIX('builder-k')); // team of 3 (K, L, M)
  const st = (await k.state()).state;
  const [b, c, d] = ['Builder B', 'Builder C', 'Builder D'].map((n) => appByName(st, n));
  // Three invites at once for the single free seat.
  const results = await Promise.all([b, c, d].map((x) => k.act('inviteBuilder', { applicantId: x.id })));
  expect(results.filter((r) => r.status === 200).length).toBe(1);
  expect(results.filter((r) => r.status === 409).length).toBe(2);

  const after = (await k.state()).state;
  const team = after.teams.find((t: { id: string }) => t.id === appByName(after, 'Builder K').teamId);
  const pending = after.invites.filter((i: { teamId: string; status: string }) => i.teamId === team.id && i.status === 'pending');
  expect(team.memberIds.length + pending.length).toBe(4);

  const invite = pending[0];
  const invitedName = after.applicants.find((a: { id: string }) => a.id === invite.applicantId).displayName as string;
  const outsiderName = ['Builder B', 'Builder C', 'Builder D'].find((n) => n !== invitedName)!;
  const local = (n: string) => FIX(n.toLowerCase().replace(' ', '-'));

  // Someone else tries to accept an invitation that is not theirs.
  const outsider = await signIn(local(outsiderName));
  expect((await outsider.act('respondInvite', { inviteId: invite.id, accept: true })).status).toBe(403);
  // The inviter cannot accept on behalf of the invitee either.
  expect((await k.act('respondInvite', { inviteId: invite.id, accept: true })).status).toBe(403);
  // Cross-band invitation is refused without revealing whether the person exists.
  const org = await signIn(FIX('organizer'));
  const e = appByName((await org.state()).state, 'Builder E');
  expect((await k.act('inviteBuilder', { applicantId: e.id })).status).toBe(403);

  const invitee = await signIn(local(invitedName));
  const [x, y] = await Promise.all([invitee.act('respondInvite', { inviteId: invite.id, accept: true }), invitee.act('respondInvite', { inviteId: invite.id, accept: true })]);
  expect([x.status, y.status].sort()).toEqual([200, 409]); // double-submit is idempotent in effect
  const fin = (await k.state()).state;
  expect(fin.teams.find((t: { id: string }) => t.id === team.id).memberIds.length).toBe(4);
  expect((await k.act('inviteBuilder', { applicantId: appByName(fin, outsiderName).id })).status).toBe(409); // full
  // One active team per person, enforced by a unique index as well.
  expect((await invitee.act('createTeam', { name: 'Second Team' })).status).toBe(409);
});

test('check-in: crew only, opaque token, duplicate scans rejected even when concurrent', async () => {
  const org = await signIn(FIX('organizer'));
  const target = appByName((await org.state()).state, 'Builder S'); // accepted, not checked in
  expect(target.checkIn.checkedInAt).toBeNull();
  expect(target.ticketToken).not.toContain('Builder');

  const crew = await signIn(FIX('crew'));
  const bad = await crew.act('checkIn', { token: 'not-a-token' });
  expect(bad.body.ok).toBe(false);
  expect(bad.body.meta.kind).toBe('invalid');
  const unknown = await crew.act('checkIn', { token: 'HTD-ZZZZ-ZZZZ-ZZZZ' });
  expect(unknown.body.meta.kind).toBe('invalid');

  const scans = await Promise.all([1, 2, 3, 4].map(() => crew.act('checkIn', { token: target.ticketToken.toLowerCase() })));
  expect(scans.filter((r) => r.body.ok).length).toBe(1);
  expect(scans.filter((r) => r.body.meta?.kind === 'duplicate').length).toBe(3);

  const st = (await crew.state()).state;
  expect(appByName(st, 'Builder S').checkIn.checkedInAt).toMatch(/^\d\d:\d\d$/);
  expect(st.log.some((e: { kind: string }) => e.kind === 'duplicate')).toBe(true);
  expect((await crew.act('setFulfillment', { applicantId: target.id, field: 'merch', value: true })).status).toBe(200);
  if (target.ageBand !== 'Open') expect((await crew.act('checkOut', { applicantId: target.id })).body.code).toBe('handover_required');
  expect((await crew.act('checkOut', { applicantId: target.id, handoverTo: 'Synthetic guardian' })).status).toBe(200);
  expect((await crew.act('checkOut', { applicantId: target.id, handoverTo: 'Synthetic guardian' })).status).toBe(409);
  // Crew cannot do organizer things.
  expect((await crew.act('setResultsPublished', { published: true })).status).toBe(403);
});

const draft = {
  title: 'Туршилтын төсөл',
  category: 'engineering',
  kind: 'physical',
  problem: 'Өвлийн улиралд гадаа ажиллах хүмүүст тулгардаг асуудал.',
  solution: 'Мэдрэгчтэй аюулгүй загвар, энгийн дохиолол бүхий шийдэл.',
  evidence: 'Гурван удаагийн туршилтын хэмжилт болон загварын зураг.',
  repoUrl: '',
  demoUrl: '',
  mockFiles: [],
  aiUse: 'none',
  aiDetail: '',
  priorWork: false,
  priorWorkDetail: '',
};

test('submission deadline is enforced on the server; submit assigns two human judges', async () => {
  const k = await signIn(FIX('builder-k')); // team-01 already has a submitted project
  const org = await signIn(FIX('organizer'));
  expect((await org.act('setSubmissionsLocked', { locked: true })).status).toBe(200);
  const blocked = await k.act('submitProject', { draft });
  expect(blocked.status).toBe(403);
  expect(blocked.body.code).toBe('deadline');
  expect((await k.act('saveDraft', { draft })).status).toBe(403);
  expect((await org.act('setSubmissionsLocked', { locked: false })).status).toBe(200);

  // A timed deadline in the past blocks as well (server clock, not the client's).
  expect((await org.act('updateSettings', { submissionDeadline: new Date(Date.now() - 60_000).toISOString() })).status).toBe(200);
  expect((await k.act('submitProject', { draft })).body.code).toBe('deadline');
  expect((await org.act('updateSettings', { submissionDeadline: null })).status).toBe(200);

  expect((await k.act('submitProject', { draft: { ...draft, kind: 'software' } })).status).toBe(400); // software needs a link
  const ok = await k.act('submitProject', { draft });
  expect(ok.status, JSON.stringify(ok.body.message)).toBe(200);
  const st = (await org.state()).state;
  const p = st.projects.find((x: { title: string }) => x.title === draft.title);
  expect(p.status).toBe('submitted');
  expect(st.assignments.filter((a: { projectId: string; status: string }) => a.projectId === p.id && a.status === 'open').length).toBeGreaterThanOrEqual(2);

  // A builder without a team cannot submit; a non-accepted user cannot either.
  const b = await signIn(FIX('builder-j')); // status: review
  expect((await b.act('submitProject', { draft })).status).toBe(403);
  // After submission, leaving the team is blocked by event rules.
  expect((await k.act('leaveTeam')).status).toBe(409);
});

test('judging: assigned judges only, rubric maxima, lock, no silent change, audited unlock, recusal', async () => {
  const org = await signIn(FIX('organizer'));
  const st = (await org.state()).state;
  const judge2 = st.judges.find((j: { name: string }) => j.name === 'Judge 02');
  const p3 = st.projects.find((p: { title: string }) => p.title === 'Хичээлийн хуваарийн туслах');
  const p4 = st.projects.find((p: { title: string }) => p.title === 'Дахин ашиглах савны цэг');

  const j2 = await signIn(FIX('judge-02'));
  const mine = (await j2.state()).state;
  // Independent reviews: a judge only ever receives their own scores.
  expect(mine.scores.every((s: { judgeId: string }) => s.judgeId === judge2.id)).toBe(true);
  expect(mine.assignments.every((a: { judgeId: string }) => a.judgeId === judge2.id)).toBe(true);

  expect((await j2.act('setCriterion', { projectId: p3.id, criterion: 'prototype', value: 31 })).status).toBe(400);
  expect((await j2.act('setCriterion', { projectId: p3.id, criterion: 'demo', value: 11 })).status).toBe(400);
  expect((await j2.act('setCriterion', { projectId: p3.id, criterion: 'demo', value: 2.5 })).status).toBe(400);
  // judgeId in the payload is ignored — it always comes from the session.
  const j3 = await signIn(FIX('judge-03'));
  const notMine = await j3.act('setCriterion', { projectId: p3.id, judgeId: judge2.id, criterion: 'demo', value: 5 });
  expect(notMine.status).toBe(403); // judge-03 is not assigned to proj-03

  for (const [criterion, value] of [['prototype', 30], ['innovation', 25], ['value', 20], ['feasibility', 15], ['demo', 10]] as const) {
    expect((await j2.act('setCriterion', { projectId: p3.id, criterion, value })).status).toBe(200);
  }
  expect((await j2.act('lockScore', { projectId: p3.id })).status).toBe(400); // note required
  expect((await j2.act('setScoreNote', { projectId: p3.id, note: 'Маш сайн нотолгоотой төсөл.' })).status).toBe(200);
  expect((await j2.act('lockScore', { projectId: p3.id })).status).toBe(200);
  expect((await j2.act('setCriterion', { projectId: p3.id, criterion: 'demo', value: 1 })).status).toBe(409); // locked
  expect((await j2.act('unlockScore', { scoreId: `${p3.id}:${judge2.id}`, reason: 'I want to change my own score' })).status).toBe(403);

  expect((await org.act('unlockScore', { scoreId: `${p3.id}:${judge2.id}`, reason: 'short' })).status).toBe(400);
  expect((await org.act('unlockScore', { scoreId: `${p3.id}:${judge2.id}`, reason: 'Шүүгч алдаатай оруулсан тул' })).status).toBe(200);
  expect((await org.state()).state.log[0].kind).toBe('unlock');

  // Conflict of interest: seeded on proj-05 for judge-01 → cannot score, recusal reassigns.
  const j1 = await signIn(FIX('judge-01'));
  const j1state = (await j1.state()).state;
  const conflicted = j1state.assignments.find((a: { conflict: string | null }) => a.conflict);
  expect((await j1.act('setCriterion', { projectId: conflicted.projectId, criterion: 'demo', value: 5 })).status).toBe(403);
  expect((await j1.act('recuse', { assignmentId: conflicted.id })).status).toBe(200);
  const afterRecuse = (await org.state()).state.assignments.filter((a: { projectId: string }) => a.projectId === conflicted.projectId);
  expect(afterRecuse.filter((a: { status: string }) => a.status === 'open').length).toBe(2);

  // Declaring a new conflict blocks scoring too.
  expect((await j2.act('declareConflict', { projectId: p4.id, reason: 'Багийн гишүүн миний хамаатан' })).status).toBe(200);
  expect((await j2.act('setCriterion', { projectId: p4.id, criterion: 'demo', value: 5 })).status).toBe(403);
});

test('results stay private until published; published data hides judges and notes', async () => {
  const visitor = await anon();
  expect((await visitor.state()).state.projects).toEqual([]);
  const org = await signIn(FIX('organizer'));
  expect((await org.act('setResultsPublished', { published: true })).status).toBe(200);
  const pub = (await visitor.state()).state;
  expect(pub.projects).toEqual([]); // publishing scores never publishes submissions without expo approval
  expect(pub.applicants).toEqual([]);
  expect(pub.scores.every((s: { note: string; status: string; judgeId: string }) => s.note === '' && s.status === 'locked' && s.judgeId.startsWith('judge-'))).toBe(true);
  expect(pub.judges).toEqual([]);
  expect((await org.act('setResultsPublished', { published: false })).status).toBe(200);
});

test('uploads: type checked by content, size limited, private to the team', async () => {
  const k = await signIn(FIX('builder-k'));
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
  const fake = await k.ctx.post('/api/uploads', { multipart: { file: { name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') } } });
  expect(fake.status()).toBe(400);
  const exe = await k.ctx.post('/api/uploads', { multipart: { file: { name: 'run.exe', mimeType: 'image/png', buffer: Buffer.from('MZ\u0090\u0000') } } });
  expect(exe.status()).toBe(400);
  const ok = await k.ctx.post('/api/uploads', { multipart: { file: { name: '../../prototype photo.png', mimeType: 'application/octet-stream', buffer: png } } });
  expect(ok.status(), await ok.text()).toBe(200);
  const { file } = await ok.json();
  expect(file.fileName).toBe('prototype photo.png'); // path stripped

  expect((await k.ctx.get(`/api/uploads/${file.id}`)).status()).toBe(423);
  expect((await k.act('reviewEvidenceSafety', { assetId: file.id, status: 'cleared', reference: 'synthetic fixture review' })).status).toBe(403);
  const evidenceAdmin = await signIn(ADMIN.email, ADMIN.password);
  expect((await evidenceAdmin.ctx.get(`/api/uploads/${file.id}`)).status()).toBe(423);
  expect((await evidenceAdmin.act('reviewEvidenceSafety', { assetId: file.id, status: 'cleared', reference: 'synthetic fixture review' })).status).toBe(200);
  const own = await k.ctx.get(`/api/uploads/${file.id}`);
  expect(own.status()).toBe(200);
  expect(own.headers()['content-disposition']).toContain('attachment');
  expect(own.headers()['x-content-type-options']).toBe('nosniff');
  const other = await signIn(FIX('builder-n')); // another team
  expect((await other.ctx.get(`/api/uploads/${file.id}`)).status()).toBe(404);
  expect((await (await anon()).ctx.get(`/api/uploads/${file.id}`)).status()).toBe(401);
  const noTeam = await signIn(FIX('builder-j')); // application still in review → no team
  const refused = await noTeam.ctx.post('/api/uploads', { multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: png } } });
  expect([400, 403]).toContain(refused.status());
});

test('password reset signs out old sessions; repeated failures lock the account', async () => {
  const a = await anon();
  const old = await signIn(TESTER.email, TESTER.password);
  expect((await a.ctx.post('/api/auth/forgot', { data: { email: 'nobody@example.org' } })).status()).toBe(200); // no enumeration
  expect((await a.ctx.post('/api/auth/forgot', { data: { email: TESTER.email } })).status()).toBe(200);
  const token = await lastMailLink(TESTER.email);
  const next = 'another-long-password-2';
  expect((await a.ctx.post('/api/auth/reset', { data: { token, password: next } })).status()).toBe(200);
  expect((await old.state()).user).toBeNull(); // old session revoked
  expect((await a.ctx.post('/api/auth/login', { data: { email: TESTER.email, password: TESTER.password } })).status()).toBe(401);
  await signIn(TESTER.email, next);

  for (let i = 0; i < 8; i++) await a.ctx.post('/api/auth/login', { data: { email: FIX('builder-z'), password: 'wrong-password-xx' } });
  const locked = await a.ctx.post('/api/auth/login', { data: { email: FIX('builder-z'), password: TEST_ENV.FIXTURE_PASSWORD } });
  expect(locked.status()).toBe(429);
});

test('lifecycle: admin only, valid transitions only, registration cannot open over fixtures', async () => {
  const admin = await signIn(ADMIN.email, ADMIN.password);
  expect((await admin.act('setLifecycle', { to: 'EVENT_LIVE' })).status).toBe(409); // not a valid step
  const blocked = await admin.act('setLifecycle', { to: 'REGISTRATION_OPEN' });
  expect(blocked.status).toBe(409);
  expect(blocked.body.code).toBe('fixtures');
  expect((await admin.state()).extra.lifecycle).toBe('INTERNAL_TESTING');

  // Admin can grant and revoke roles; the last admin cannot be removed.
  const users = (await admin.state()).extra.users;
  const meId = (await admin.state()).user.id;
  const crewCandidate = users.find((u: { email: string }) => u.email === FIX('builder-t'));
  expect((await admin.act('setRole', { userId: crewCandidate.id, role: 'crew', grant: true })).status).toBe(200);
  const t = await signIn(FIX('builder-t'));
  expect((await t.state()).user.roles).toContain('crew');
  expect((await admin.act('setRole', { userId: crewCandidate.id, role: 'crew', grant: false })).status).toBe(200);
  expect((await t.act('checkIn', { token: 'HTD-AAAA-BBBB-CCCC' })).status).toBe(401); // previous session revoked
  const signedInAgain = await signIn(FIX('builder-t'));
  expect((await signedInAgain.act('checkIn', { token: 'HTD-AAAA-BBBB-CCCC' })).status).toBe(403);
  expect((await admin.act('setRole', { userId: meId, role: 'admin', grant: false })).status).toBe(409);

  expect((await admin.act('setLifecycle', { to: 'CONCEPT' })).status).toBe(200);
  // CONCEPT: accounts can still be created, but applying to the hackathon is closed (separate workflow).
  const late = await (await anon()).ctx.post('/api/auth/register', { data: { email: 'late@example.org', password: 'a-long-test-password', displayName: 'Late' } });
  expect(late.status()).toBe(200);
  const tester = await anon();
  const lateToken = await lastMailLink('late@example.org');
  expect((await tester.ctx.post('/api/auth/verify', { data: { token: lateToken } })).status()).toBe(200);
  const refused = await tester.act('submitApplication', { input: application('Open') });
  expect(refused.status).toBe(403);
  expect(refused.body.code).toBe('closed');
  expect((await admin.act('setLifecycle', { to: 'INTERNAL_TESTING' })).status).toBe(200);
});

test('Tarvaga answers known questions without Anthropic configuration', async () => {
  const visitor = await anon();
  const known = await visitor.ctx.post('/api/guide', { data: { question: 'Хэзээ, хаана болох вэ?' } });
  expect((await known.json()).answer).toContain('баталгаажаагүй');
  const fallback = await visitor.ctx.post('/api/guide', { data: { question: 'Прототипын жишээ байна уу?' } });
  expect((await fallback.json()).answer).toContain('баталгаатай хариулт');
});

test('guardian verification precedes ticket issuance and leaves no seat reserved', async () => {
  const participant = await anon();
  const email = 'synthetic.youth@example.org';
  expect((await participant.ctx.post('/api/auth/register', { data: { email, password: 'synthetic-only-password', displayName: 'Synthetic Youth' } })).status()).toBe(200);
  expect((await participant.ctx.post('/api/auth/verify', { data: { token: await lastMailLink(email) } })).status()).toBe(200);
  const input = { ...application('Youth'), guardianName: 'Synthetic Guardian', guardianContact: '+976 99000003', detail: { ...DETAIL, guardianEmail: 'guardian@example.org', guardianRelation: 'father' } };
  const pending = await participant.act('submitApplication', { input });
  expect(pending.body.meta.kind).toBe('consent_required');
  const state = await participant.state();
  const applicationId = state.state.currentApplicantId;
  expect(state.state.applicants.find((item: { id: string }) => item.id === applicationId).ticketToken).toBe('');
  expect((await participant.act('verifyGuardian', { applicantId: applicationId })).status).toBe(403);
  const organizer = await signIn(FIX('organizer'));
  // A signed written form, checked by the organizer; verification registers the participant automatically.
  expect((await organizer.act('verifyGuardian', { applicantId: applicationId, method: 'written' })).status).toBe(200);
  expect((await participant.act('submitApplication', { input })).status).toBe(200); // idempotent: already registered
  expect((await participant.state()).extra.me.applicationStatus).toBe('accepted');
});

test('staff can privately respond to a support request and notify its owner', async () => {
  const builder = await signIn(FIX('builder-k'));
  const unrelated = await signIn(FIX('builder-n'));
  const crew = await signIn(FIX('crew'));
  expect((await builder.act('requestSupport', { kind: 'mentor', message: 'Энэ бол туршилтын менторын хүсэлт.' })).status).toBe(200);
  const [request] = (await builder.state()).extra.support;
  expect((await unrelated.state()).extra.support).toEqual([]);
  expect((await unrelated.act('resolveSupport', { requestId: request.id, answer: 'Туршилтын хариулт.' })).status).toBe(403);
  expect((await crew.state()).extra.supportDesk).toEqual(expect.arrayContaining([expect.objectContaining({ id: request.id })]));
  expect((await crew.act('resolveSupport', { requestId: request.id, answer: 'Туршилтын хариулт.' })).status).toBe(200);
  const after = (await builder.state()).extra;
  expect(after.support[0]).toMatchObject({ resolved: true, answer: 'Туршилтын хариулт.' });
  expect(after.notifications[0].message).toContain('хариу ирлээ');
  expect((await (await anon()).ctx.get('/api/v1/notifications')).status()).toBe(401);

  // Generate a second notice, then page through those received by this account only.
  expect((await builder.act('requestSupport', { kind: 'mentor', message: 'Second synthetic support request.' })).status).toBe(200);
  const [secondRequest] = (await builder.state()).extra.support;
  expect((await crew.act('resolveSupport', { requestId: secondRequest.id, answer: 'Second synthetic response.' })).status).toBe(200);
  const page = await builder.ctx.get('/api/v1/notifications?limit=1');
  expect(page.status()).toBe(200);
  expect(page.headers()['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
  const first = await page.json();
  expect(first.items).toHaveLength(1);
  const cursor = first.nextCursor;
  expect(cursor).toBe(first.items[0].id);
  const next = await (await builder.ctx.get('/api/v1/notifications', { params: { cursor, limit: 1 } })).json();
  expect(next.items[0].id).not.toBe(cursor);
  expect((await (await unrelated.ctx.get('/api/v1/notifications', { params: { cursor } })).json()).items).toEqual([]);
  expect((await unrelated.ctx.patch('/api/v1/notifications', { data: { notificationId: cursor } })).status()).toBe(200);
  const notice = async () => (await (await builder.ctx.get('/api/v1/notifications?limit=1')).json()).items[0];
  expect((await notice()).readAt).toBeNull();
  expect((await builder.ctx.patch('/api/v1/notifications', { data: { notificationId: cursor } })).status()).toBe(200);
  const readAt = (await notice()).readAt;
  expect(readAt).toEqual(expect.any(String));
  expect((await builder.ctx.patch('/api/v1/notifications', { data: { notificationId: cursor } })).status()).toBe(200);
  expect((await notice()).readAt).toBe(readAt);
});

test('notification stream is personal, observes concurrent inbox writes and closes after logout', async () => {
  const path = '/api/v1/notifications/stream';
  const guest = await anon();
  expect((await guest.ctx.get(path)).status()).toBe(401);
  const owner = await signIn(FIX('builder-k'));
  const other = await signIn(FIX('builder-n'));
  const crew = await signIn(FIX('crew'));
  expect((await owner.ctx.get(path, { headers: { 'sec-fetch-site': 'same-site' } })).status()).toBe(403);

  async function connect(account: typeof owner) {
    const cookie = (await account.ctx.storageState()).cookies.map(({ name, value }) => name + '=' + value).join('; ');
    const response = await fetch(LIVE_URL + path, { headers: { cookie }, signal: AbortSignal.timeout(13_000) });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('cache-control')).toContain('no-store');
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';
    return {
      async frame() {
        while (!pending.includes('\n\n')) {
          const result = await reader.read();
          expect(result.done).toBe(false);
          pending += result.value;
        }
        const at = pending.indexOf('\n\n');
        const frame = pending.slice(0, at);
        pending = pending.slice(at + 2);
        return frame;
      },
      cancel: () => reader.cancel(),
    };
  }

  expect((await owner.act('requestSupport', { kind: 'mentor', message: 'Realtime synthetic support.' })).status).toBe(200);
  const [support] = (await owner.state()).extra.support;
  const [mine, unrelated] = await Promise.all([connect(owner), connect(other)]);
  try {
    expect(await mine.frame()).toContain('event: changed\ndata: {}');
    expect(await unrelated.frame()).toContain('event: changed\ndata: {}');
    expect((await crew.act('resolveSupport', { requestId: support.id, answer: 'Realtime synthetic response.' })).status).toBe(200);
    expect(await mine.frame()).toBe('event: changed\ndata: {}');
    expect(await unrelated.frame()).toBe(': heartbeat');
    const [notice] = (await (await owner.ctx.get('/api/v1/notifications')).json()).items;
    const writes = await Promise.all([1, 2].map(() => owner.ctx.patch('/api/v1/notifications', { data: { notificationId: notice.id } })));
    expect(writes.map(res => res.status())).toEqual([200, 200]);
    expect(await mine.frame()).toBe('event: changed\ndata: {}');
    expect((await owner.ctx.post('/api/auth/logout')).status()).toBe(200);
    expect(await mine.frame()).toBe('event: closed\ndata: {}');
  } finally {
    await Promise.allSettled([mine.cancel(), unrelated.cancel()]);
  }
});
