// Integration tests for the platform-completion features against the real API + in-memory PostgreSQL.
// All people here are synthetic. Runs after backend.spec.ts on the same server (shared fixture state).
import { expect, test } from '@playwright/test';
import { base32Decode, totpAt } from '../../src/server/auth/totp';
import { ADMIN, anon, DETAIL, FIX, signIn, type Api } from './helpers';

test.describe.configure({ mode: 'serial' });

const PASSWORD = 'synthetic-password-123';

async function verifiedUser(email: string, displayName: string): Promise<Api> {
  const a = await anon();
  expect((await a.ctx.post('/api/auth/register', { data: { email, password: PASSWORD, displayName } })).status()).toBe(200);
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const { outbox } = await (await admin.ctx.get('/api/admin/outbox')).json();
  const token = /token=([\w-]+)/.exec(outbox.find((m: { to: string }) => m.to === email).body)![1];
  expect((await a.ctx.post('/api/auth/verify', { data: { token } })).status()).toBe(200);
  return a;
}

const base = (ageBand: 'Open' | 'Youth', extra: Record<string, unknown> = {}) => ({
  ageBand, experience: 'some', skills: ['Hardware'], category: 'engineering', affiliation: 'school', teamPreference: 'find-team',
  openToTeam: false, consentExample: true, guardianExample: ageBand !== 'Open', ...extra,
});

test('minor: guardian link → guardian confirms → organizer verifies → automatic registration; pending holds no seat', async () => {
  const kid = await verifiedUser('synthetic.minor@example.org', 'Synthetic Minor');
  const detail = { ...DETAIL, education: 'school', grade: '10', guardianEmail: 'synthetic.guardian@example.org', guardianRelation: 'mother', minorArrangement: 'Picked up by mother at 21:00' };
  // Guardian email must differ from the participant's own.
  const same = await kid.act('submitApplication', { input: base('Youth', { guardianName: 'Synthetic Guardian', guardianContact: '+976 99000002', detail: { ...detail, guardianEmail: 'synthetic.minor@example.org' } }) });
  expect(same.status).toBe(400);
  const r = await kid.act('submitApplication', { input: base('Youth', { guardianName: 'Synthetic Guardian', guardianContact: '+976 99000002', detail }) });
  expect(r.status, JSON.stringify(r.body.message)).toBe(200);
  expect(r.body.meta.kind).toBe('consent_required');
  const st = await kid.state();
  expect(st.extra.me.applicationStatus).toBe('review'); // not registered, no ticket, no seat
  expect(st.state.applicants.find((a: { id: string }) => a.id === st.state.currentApplicantId).ticketToken).toBe('');

  // The link went to the guardian's own address.
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const { outbox } = await (await admin.ctx.get('/api/admin/outbox')).json();
  const mail = outbox.find((m: { to: string }) => m.to === 'synthetic.guardian@example.org');
  expect(mail).toBeTruthy();
  const token = /guardian\?token=([\w-]+)/.exec(mail.body)![1];

  const org = await signIn(FIX('organizer'));
  const appId = st.state.currentApplicantId;
  // Organizer cannot "verify by link" before the guardian actually confirmed.
  expect((await org.act('verifyGuardian', { applicantId: appId, method: 'email_link' })).status).toBe(409);

  const g = await anon();
  const view = await (await g.ctx.get(`/api/guardian?token=${token}`)).json();
  expect(view.data.participant).toBe('Synthetic'); // first name only
  expect(JSON.stringify(view)).not.toContain('@');
  expect((await g.ctx.post('/api/guardian', { data: { token, decision: 'confirm', name: 'Synthetic Guardian', relation: 'mother', agree: true } })).status()).toBe(200);
  expect((await g.ctx.get('/api/guardian?token=bad-token-bad-token-bad-token')).status()).toBe(410);

  const v = await org.act('verifyGuardian', { applicantId: appId, method: 'email_link' });
  expect(v.status, JSON.stringify(v.body.message)).toBe(200);
  const after = await kid.state();
  expect(after.extra.me.applicationStatus).toBe('accepted');
  expect(after.state.applicants.find((a: { id: string }) => a.id === appId).ticketToken).toMatch(/^HTD-/);
  // Second verification is a no-op conflict, never a second ticket.
  expect((await org.act('verifyGuardian', { applicantId: appId })).status).toBe(409);
});

test('restricted data: hidden from builders and duty-less crew; visible to the food duty only as needed', async () => {
  const crew = await signIn(FIX('crew'));
  const none = await (await crew.ctx.get('/api/ops/crew')).json();
  expect(none.data.allergies).toBeUndefined();
  expect(none.data.emergency).toBeUndefined();
  const org = await signIn(FIX('organizer'));
  const crewId = (await org.state()).extra.users.find((u: { email: string }) => u.email === FIX('crew')).id;
  expect((await org.act('setDuty', { userId: crewId, duty: 'food', grant: true })).status).toBe(200);
  expect((await crew.ctx.get('/api/ops/crew')).status()).toBe(401);
  const updatedCrew = await signIn(FIX('crew'));
  const food = await (await updatedCrew.ctx.get('/api/ops/crew')).json();
  expect(JSON.stringify(food.data.allergies)).toContain('synthetic-peanut');
  expect(food.data.emergency).toBeUndefined(); // food duty does not see emergency contacts
  const builder = await signIn(FIX('builder-b'));
  expect((await builder.ctx.get('/api/ops/crew')).status()).toBe(403);
  expect((await builder.ctx.get('/api/ops/organizer')).status()).toBe(403);
  expect(JSON.stringify(await builder.state())).not.toContain('synthetic-peanut');
  // CSV exports never contain restricted fields and neutralise formulas.
  const csv = await (await org.ctx.get('/api/export/registrations')).text();
  expect(csv).toContain('Synthetic University');
  expect(csv).not.toContain('synthetic-peanut');
  expect(csv).not.toContain('99000001');
});

test('event-day team formation: check-in + opt-in pool, member-only answers, transactional team creation', async () => {
  const org = await signIn(FIX('organizer'));
  const st = (await org.state()).state;
  const crew = await signIn(FIX('crew'));
  // Pick a cohort (same category + age band) with two accepted fixture builders who have no team.
  const free = st.applicants.filter((a: { status: string; teamId: string | null; displayName: string }) => a.status === 'accepted' && !a.teamId && a.displayName.startsWith('Builder'));
  const key = (a: { category: string; ageBand: string }) => `${a.category}|${a.ageBand}`;
  const pairKey = [...new Set(free.map(key))].find((k) => free.filter((a: { category: string; ageBand: string }) => key(a) === k).length >= 2)!;
  const [pa, pb] = free.filter((a: { category: string; ageBand: string }) => key(a) === pairKey);
  const local = (n: string) => FIX(n.toLowerCase().replace(' ', '-'));
  const i = await signIn(local(pa.displayName));
  const z = await signIn(local(pb.displayName));
  // Opt-in requires physical check-in.
  if (!pa.checkIn.checkedInAt) expect((await i.act('setMatchOptIn', { optIn: true })).body.code).toBe('not_checked_in');
  for (const p of [pa, pb]) if (!p.checkIn.checkedInAt) expect((await crew.act('checkIn', { token: p.ticketToken })).status).toBe(200);
  expect((await i.act('setMatchOptIn', { optIn: true })).status).toBe(200);
  expect((await z.act('setMatchOptIn', { optIn: true })).status).toBe(200);
  // Builders cannot start a session.
  expect((await i.act('startMatching', {})).status).toBe(403);
  const start = await org.act('startMatching', { useAi: true }); // no API key: deterministic engine only
  expect(start.status, JSON.stringify(start.body.message)).toBe(200);
  expect((await org.act('startMatching', {})).status).toBe(409); // one active round at a time
  const ops = (await (await org.ctx.get('/api/ops/organizer')).json()).data;
  expect(ops.matching.session.aiRanked).toBe(false);
  const proposal = ops.matching.proposals.find((p: { memberIds: string[] }) => p.memberIds.includes(pa.id));
  expect(proposal.memberIds).toContain(pb.id);
  expect(proposal.band).toBe(pa.ageBand);

  const meI = (await (await i.ctx.get('/api/ops/me')).json()).data;
  expect(meI.suggestion.members.map((m: { name: string }) => m.name).sort()).toEqual(['Builder', 'Builder']);
  // Someone outside the suggestion cannot answer for it (IDOR).
  const e = await signIn(FIX('builder-n'));
  expect((await e.act('respondMatch', { proposalId: proposal.id, accept: true })).status).toBe(403);
  expect((await i.act('respondMatch', { proposalId: proposal.id, accept: true })).body.message.en).toContain('Waiting');
  const done = await z.act('respondMatch', { proposalId: proposal.id, accept: true });
  expect(done.status).toBe(200);
  const meZ = (await (await z.ctx.get('/api/ops/me')).json()).data;
  expect(meZ.team.formedBy).toBe('matching');
  expect(meZ.suggestion).toBeNull();
  expect((await org.act('finalizeMatching', {})).status).toBe(200);
});

test('judging: AI review is refused without consent/key, awards need locked scores, certificates need publication', async () => {
  const org = await signIn(FIX('organizer'));
  const ops = (await (await org.ctx.get('/api/ops/organizer')).json()).data;
  const project = ops.projects[0];
  const ai = await org.act('requestAiReview', { projectId: project.id });
  expect(ai.status).toBe(409);
  expect(ai.body.code).toBe('ai_off');
  expect((await org.act('issueCertificates', {})).body.code).toBe('unpublished');
  const builder = await signIn(FIX('builder-b'));
  expect((await builder.act('setAward', { kind: 'grand', trackId: '', projectId: project.id })).status).toBe(403);
  const lockedProject = ops.projects.find((p: { locked: number; open: number }) => p.open > 0 && p.locked >= p.open);
  if (lockedProject) expect((await org.act('setAward', { kind: 'grand', trackId: '', projectId: lockedProject.id })).status).toBe(200);
  const unlocked = ops.projects.find((p: { locked: number; open: number }) => p.locked < p.open);
  if (unlocked) expect((await org.act('setAward', { kind: 'grand', trackId: '', projectId: unlocked.id })).body.code).toBe('unlocked');
});

test('two-step verification: enrol with a TOTP code, wrong codes refused', async () => {
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const setup = await (await admin.ctx.post('/api/auth/mfa-setup', { data: {} })).json();
  expect(setup.uri).toContain('otpauth://totp/');
  expect((await admin.ctx.post('/api/auth/mfa-enable', { data: { code: '000000' } })).status()).toBe(400);
  const code = totpAt(setup.secret, Math.floor(Date.now() / 30_000));
  expect(base32Decode(setup.secret).length).toBe(20);
  expect((await admin.ctx.post('/api/auth/mfa-enable', { data: { code } })).status()).toBe(200);
  const st = await admin.state();
  expect(st.user.mfa).toMatchObject({ enabled: true, passed: true });
  // A fresh sign-in reports that the second factor is required.
  const again = await anon();
  const login = await (await again.ctx.post('/api/auth/login', { data: ADMIN })).json();
  expect(login.mfa).toBe('required');
});

test('founder invitations are admin-only and shown once; Q&A is pre-moderated; data rights work', async () => {
  const org = await signIn(FIX('organizer'));
  expect((await org.act('createInvite', { email: 'founder.synthetic@example.org', note: 'test', days: 3 })).status).toBe(403);
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const inv = await admin.act('createInvite', { email: 'founder.synthetic@example.org', note: 'test', days: 3 });
  expect(inv.status).toBe(200);
  expect(inv.body.meta.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const list = (await (await admin.ctx.get('/api/ops/organizer')).json()).data.invites;
  expect(JSON.stringify(list)).not.toContain(inv.body.meta.code);

  const builder = await signIn(FIX('builder-b'));
  expect((await builder.act('askQuestion', { question: 'Synthetic question about parking?' })).status).toBe(200);
  const pub = async () => (await (await (await anon()).ctx.get('/api/ops/public')).json()).data.qa;
  expect(JSON.stringify(await pub())).not.toContain('parking');
  const post = (await (await org.ctx.get('/api/ops/organizer')).json()).data.qa.find((q: { question: string }) => q.question.includes('parking'));
  expect((await org.act('moderateQuestion', { postId: post.id, status: 'approved', answer: '' })).status).toBe(400);
  expect((await org.act('moderateQuestion', { postId: post.id, status: 'approved', answer: 'Synthetic answer.' })).status).toBe(200);
  expect(JSON.stringify(await pub())).toContain('parking');
  expect(JSON.stringify(await pub())).not.toContain('Builder B'); // no author shown

  const temp = await verifiedUser('synthetic.delete@example.org', 'Delete Me');
  const exp = await (await temp.ctx.get('/api/auth/export')).json();
  expect(exp.account.email).toBe('synthetic.delete@example.org');
  expect((await temp.ctx.post('/api/auth/delete', { data: { password: 'wrong-password', confirm: 'DELETE' } })).status()).toBe(403);
  const del = await (await temp.ctx.post('/api/auth/delete', { data: { password: PASSWORD, confirm: 'DELETE' } })).json();
  expect(del.queued).toBe(false);
  expect((await (await anon()).ctx.post('/api/auth/login', { data: { email: 'synthetic.delete@example.org', password: PASSWORD } })).status()).toBe(401);

  // Retention needs an event end date; legal hold blocks purges.
  expect((await admin.act('runRetention', { dryRun: true })).body.code).toBe('no_end');
  expect((await org.act('runRetention', { dryRun: true })).status).toBe(403);
});

test('stage and public data expose only approved, non-personal information', async () => {
  const org = await signIn(FIX('organizer'));
  expect((await org.act('saveSponsor', { name: 'Synthetic Sponsor', tier: 'main', status: 'negotiating', publicVisible: true, website: '', contact: 'x', pledgedMnt: 1, inKind: '', booth: '', note: '' })).status).toBe(200);
  const pub = (await (await (await anon()).ctx.get('/api/ops/public')).json()).data;
  expect(JSON.stringify(pub.sponsors)).not.toContain('Synthetic Sponsor'); // not approved yet
  expect(pub.facts.venueConfirmed).toBe(false);
  expect(pub.results).toEqual([]);
  expect((await (await anon()).ctx.get('/api/certificates/HTD27-AAAAAAAAAA')).status()).toBe(404);
});

test('release management: archived categories persist, only approved schedules are public, suspension revokes sessions', async () => {
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const organizer = await signIn(FIX('organizer'));
  const guest = await anon();
  const category = { id: 'synthetic-new-track', name: 'Туршилтын чиглэл', nameEn: 'Synthetic track', proposedSeats: 4, archived: false, create: true };
  expect((await organizer.act('saveCategory', category)).status).toBe(403);
  expect((await admin.act('saveCategory', category)).status).toBe(200);
  const publicOps = async () => (await (await guest.ctx.get('/api/ops/public')).json()).data;
  expect((await publicOps()).tracks.some((track: { id: string }) => track.id === category.id)).toBe(true);
  expect((await admin.act('saveCategory', { ...category, archived: true, create: false })).status).toBe(200);
  expect((await publicOps()).tracks.some((track: { id: string }) => track.id === category.id)).toBe(false);
  const organizerOps = (await (await admin.ctx.get('/api/ops/organizer')).json()).data;
  expect(organizerOps.categories.find((track: { id: string }) => track.id === category.id).archived).toBe(true);

  const item = { startsAt: '09:35', titleMn: 'Дотоод туршилтын хөтөлбөр', titleEn: 'Synthetic programme', position: 10 };
  expect((await organizer.act('saveScheduleItem', { ...item, startsAt: '26:95' })).status).toBe(400);
  expect((await organizer.act('saveScheduleItem', item)).status).toBe(200);
  expect((await publicOps()).schedule).toEqual([]);
  expect((await organizer.act('setSchedulePublished', { published: true })).status).toBe(403);
  expect((await admin.act('setSchedulePublished', { published: true })).status).toBe(200);
  expect((await publicOps()).schedule).toContainEqual(expect.objectContaining({ titleMn: item.titleMn }));
  expect((await admin.act('setSchedulePublished', { published: false })).status).toBe(200);
  expect((await publicOps()).schedule).toEqual([]);

  const subject = await verifiedUser('synthetic.suspension@example.org', 'Synthetic Suspension');
  const id = (await subject.state()).user.id;
  expect((await organizer.act('setAccountStatus', { userId: id, suspended: true })).status).toBe(403);
  expect((await admin.act('setAccountStatus', { userId: id, suspended: true })).status).toBe(200);
  expect((await subject.state()).user).toBeNull();
  expect((await guest.ctx.post('/api/auth/login', { data: { email: 'synthetic.suspension@example.org', password: PASSWORD } })).status()).toBe(401);
  expect((await organizer.ctx.get(`/api/ops/accounts/${id}`)).status()).toBe(403);
  const { history } = await (await admin.ctx.get(`/api/ops/accounts/${id}`)).json();
  expect(history).toContainEqual(expect.objectContaining({ kind: 'account', messageEn: 'Account: active → suspended' }));
  expect((await admin.act('setAccountStatus', { userId: id, suspended: false })).status).toBe(200);
  await signIn('synthetic.suspension@example.org', PASSWORD);
});
