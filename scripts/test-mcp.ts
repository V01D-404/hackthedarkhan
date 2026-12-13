// HTD MCP server test. Disposable, empty local PostgreSQL only (htd_mcp_test). No .env loading, synthetic data only.
// Run: node --import tsx scripts/test-mcp.ts
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { DARKHAN as id } from '../src/lib/darkhan';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import type { Actor } from '../src/server/os-access';
import { createMcpToken, hashMcpToken, listMcpTokens, newMcpToken, revokeMcpToken, verifyMcpToken } from '../src/server/mcp/auth';
import { createHtdMcpServer } from '../src/server/mcp/server';
import { GET, DELETE, POST } from '../src/app/api/mcp/route.live';

let passed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  await fn();
  passed++;
  console.log('ok', passed, '-', name);
};

const PUBLIC = ['get_event_info', 'get_registration_guide', 'get_schedule', 'get_rules', 'get_capacity_summary'];
const PROTECTED = ['get_operations_summary', 'get_team_coverage_summary'];

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/htd_mcp_test');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  assert(!process.env.VERCEL && !process.env.HTD_HOSTED, 'must not run hosted');
  process.env.RATE_LIMIT_SCALE = '20';
  delete process.env.APP_URL;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();

  // ── synthetic fixtures ──────────────────────────────────────────────
  const mk = (tag: string, i: number, extra: Partial<typeof s.users.$inferInsert> = {}) => ({
    email: `mcp-${tag}-${i}@fixture.test`,
    passwordHash: 'fixture',
    emailVerifiedAt: new Date(Date.now() - 86_400_000),
    totpEnabledAt: new Date(Date.now() - 86_400_000),
    isFixture: true,
    ...extra,
  });
  const students = await db.insert(s.users).values(Array.from({ length: 6 }, (_, i) => mk('student', i))).returning();
  const mentors = await db.insert(s.users).values(Array.from({ length: 3 }, (_, i) => mk('mentor', i))).returning();
  const judges = await db.insert(s.users).values(Array.from({ length: 4 }, (_, i) => mk('judge', i))).returning();
  const [organizer, outsider, noTotp, unverified] = await db
    .insert(s.users)
    .values([mk('organizer', 0), mk('outsider', 0), mk('nototp', 0, { totpEnabledAt: null }), mk('unverified', 0, { emailVerifiedAt: null })])
    .returning();
  const everyone = [...students, ...mentors, ...judges, organizer, outsider, noTotp, unverified];
  await db.insert(s.userProfiles).values(everyone.map((u, i) => ({ userId: u.id, displayName: 'Зохиомол Хүн ' + i })));
  const grant = (userId: string, role: 'organizer' | 'mentor' | 'judge' | 'participant') =>
    db.insert(s.scopedRoleGrants).values({ userId, role, eventId: id }).returning();
  const orgGrants = await grant(organizer.id, 'organizer');
  await grant(noTotp.id, 'organizer');
  await grant(unverified.id, 'organizer');
  await grant(outsider.id, 'participant');
  for (const m of mentors) await grant(m.id, 'mentor');
  for (const j of judges) await grant(j.id, 'judge');
  const schoolNames = ['Зохиомол сургууль Альфа', 'Зохиомол сургууль Бета'];
  await db.insert(s.osSchools).values(schoolNames.map((name) => ({ eventId: id, key: name.toLowerCase(), name })));
  const statuses = ['accepted', 'accepted', 'accepted', 'submitted', 'waitlist', 'rejected'] as const;
  await db.insert(s.osApplications).values(
    students.map((u, i) => ({
      eventId: id,
      userId: u.id,
      status: statuses[i],
      revision: 1,
      queueNo: i + 1,
      adult: false,
      verifiedAt: statuses[i] === 'accepted' ? new Date() : null,
      answers: { name: 'Фикстур Нэр ' + i, school: schoolNames[i % 2], skill: 'Код', intro: 'Фикстур танилцуулга ' + i, plan: 'Багтай' },
      questions: [],
      policyVersion: 'TEST',
      acceptedPolicy: 'TEST',
    })),
  );
  const teams = await db
    .insert(s.osTeams)
    .values([
      { eventId: id, name: 'Фикстур баг Нэг', recruiting: false, captainId: students[0].id },
      { eventId: id, name: 'Фикстур баг Хоёр', recruiting: true, captainId: students[1].id },
    ])
    .returning();
  await db.insert(s.osTeamMembers).values([
    { eventId: id, teamId: teams[0].id, userId: students[0].id },
    { eventId: id, teamId: teams[0].id, userId: students[2].id },
    { eventId: id, teamId: teams[1].id, userId: students[1].id },
  ]);
  await db.insert(s.osMentorIntake).values(
    mentors.map((m, i) => ({ eventId: id, userId: m.id, seat: i < 2 ? i + 1 : null, expertise: ['Код'], bio: 'Зохиомол туршлага', policyVersion: 'TEST', adultConfirmed: true })),
  );
  await db.insert(s.osGuidance).values({ eventId: id, teamId: teams[0].id, mentorId: mentors[0].id, note: 'Фикстур тэмдэглэл' });
  await db.insert(s.osTickets).values([
    { eventId: id, userId: students[0].id, token: 'fixture-ticket-0', checkedInAt: new Date(), checkedInBy: organizer.id },
    { eventId: id, userId: students[1].id, token: 'fixture-ticket-1', checkedInAt: new Date(), checkedOutAt: new Date() },
    { eventId: id, userId: students[2].id, token: 'fixture-ticket-2' },
  ]);
  await db.insert(s.osChecklist).values([
    { eventId: id, title: 'Фикстур ажил 1', done: true },
    { eventId: id, title: 'Фикстур ажил 2' },
    { eventId: id, title: 'Фикстур ажил 3' },
  ]);
  const projects = await db
    .insert(s.osProjects)
    .values([
      { eventId: id, teamId: teams[0].id, title: 'Фикстур төсөл Нэг', summary: 'Фикстур тайлбар', booth: 1, category: 'digital' },
      { eventId: id, teamId: teams[1].id, title: 'Фикстур төсөл Хоёр', summary: 'Фикстур тайлбар 2', category: 'open' },
    ])
    .returning();
  const [submission] = await db
    .insert(s.osSubmissions)
    .values({ projectId: projects[0].id, revision: 1, snapshot: { title: 'Фикстур төсөл Нэг', summary: 'Фикстур тайлбар' } as never, submittedBy: students[0].id })
    .returning();
  const [round] = await db.insert(s.osRounds).values({ eventId: id, name: 'EXPO', minimumJudges: 3, criteria: [], state: 'open', stage: 'expo' }).returning();
  await db.insert(s.osAssignments).values(
    judges.map((j, i) => ({
      roundId: round.id,
      projectId: projects[0].id,
      submissionId: submission.id,
      judgeId: j.id,
      values: i < 3 ? { a: 7 } : null,
      lockedAt: i < 3 ? new Date() : null,
      recusal: i === 3 ? 'Фикстур шалтгаан' : null,
    })),
  );
  const secrets = [
    ...everyone.flatMap((u) => [u.id, u.email]),
    ...everyone.map((_, i) => 'Зохиомол Хүн ' + i),
    ...schoolNames,
    'Фикстур',
    'fixture-ticket',
    teams[0].id,
    projects[0].id,
    submission.id,
    round.id,
  ];
  const assertClean = (label: string, value: unknown) => {
    const text = JSON.stringify(value);
    for (const secret of secrets) assert(!text.includes(secret), `${label} leaked fixture data: ${secret.slice(0, 12)}…`);
    assert(!/htdmcp_|@fixture\.test|hash/i.test(text), `${label} leaked token/email/hash material`);
  };

  // ── tokens ─────────────────────────────────────────────────────────
  const actor = (u: { id: string }, grants: Actor['grants'], mfa = true): Actor => ({ id: u.id, founder: false, mfa, grants });
  const orgActor = actor(organizer, orgGrants);
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const valid = await run((tx) => createMcpToken(tx, orgActor, { label: 'Туршилт', days: 7 }));
  const revokedToken = await run((tx) => createMcpToken(tx, orgActor, { label: 'Цуцлах', days: 1 }));
  await check('token format, hash-only storage, no hash in list', async () => {
    assert.match(valid.token, /^htdmcp_[A-Za-z0-9_-]{43}$/);
    const [row] = await db.select().from(s.osMcpTokens).where(eq(s.osMcpTokens.id, valid.id));
    assert.equal(row.hash, hashMcpToken(valid.token));
    assert.match(row.hash, /^[0-9a-f]{64}$/);
    assert(!JSON.stringify(row).includes(valid.token));
    const listed = await run((tx) => listMcpTokens(tx, orgActor));
    assert.equal(listed.length, 2);
    assert(!JSON.stringify(listed).includes(row.hash) && !('hash' in listed[0]) && !('token' in listed[0]));
  });
  await check('revoke own token + audit rows', async () => {
    await run((tx) => revokeMcpToken(tx, orgActor, revokedToken.id));
    await assert.rejects(run((tx) => revokeMcpToken(tx, orgActor, revokedToken.id)), { status: 404 });
    await assert.rejects(run((tx) => revokeMcpToken(tx, actor(outsider, []), valid.id)), { status: 404 });
    const audit = await db.select().from(s.osAudit).where(eq(s.osAudit.eventId, id));
    assert.equal(audit.filter((a) => a.action === 'mcp_token_created').length, 2);
    assert.equal(audit.filter((a) => a.action === 'mcp_token_revoked' && a.subject === revokedToken.id).length, 1);
  });
  await check('non-staff, non-MFA cannot create tokens; cap of 5 active', async () => {
    const outsiderGrants = await db.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, outsider.id));
    await assert.rejects(run((tx) => createMcpToken(tx, actor(outsider, outsiderGrants), { label: 'x', days: 7 })), { status: 403 });
    await assert.rejects(run((tx) => createMcpToken(tx, { ...orgActor, mfa: false }, { label: 'x', days: 7 })), { status: 403 });
    for (let i = 0; i < 4; i++) await run((tx) => createMcpToken(tx, orgActor, { label: 'Нэмэлт ' + i, days: 1 }));
    await assert.rejects(run((tx) => createMcpToken(tx, orgActor, { label: 'Зургаа', days: 1 })), { status: 409 });
  });
  const insertRaw = async (userId: string, expiresAt: Date) => {
    const token = newMcpToken();
    await db.insert(s.osMcpTokens).values({ eventId: id, userId, hash: hashMcpToken(token), label: 'raw', expiresAt });
    return token;
  };
  const future = new Date(Date.now() + 86_400_000);
  const expired = await insertRaw(organizer.id, new Date(Date.now() - 1000));
  await check('active tokens remain visible after fifty rotations', async () => {
    await db.insert(s.osMcpTokens).values(Array.from({ length: 51 }, () => ({
      eventId: id, userId: organizer.id, hash: hashMcpToken(newMcpToken()), label: 'old', expiresAt: new Date(0),
    })));
    const tokens = await run(tx => listMcpTokens(tx, orgActor));
    assert.equal(tokens.length, 50);
    assert(tokens.slice(0,5).every(t => !t.revokedAt && t.expiresAt > new Date()));
    assert(tokens.some(t => t.id === valid.id));
  });
  const outsiderToken = await insertRaw(outsider.id, future);
  const noTotpToken = await insertRaw(noTotp.id, future);
  const unverifiedToken = await insertRaw(unverified.id, future);
  const judgeToken = await insertRaw(judges[0].id, future);
  await check('verifyMcpToken accepts only a valid organizer token', async () => {
    assert.deepEqual(await verifyMcpToken(valid.token), { userId: organizer.id });
    const [used] = await db.select().from(s.osMcpTokens).where(eq(s.osMcpTokens.id, valid.id));
    assert(used.lastUsedAt instanceof Date);
    for (const bad of [null, '', 'htdmcp_short', expired, revokedToken.token, outsiderToken, noTotpToken, unverifiedToken, judgeToken, newMcpToken()])
      assert.equal(await verifyMcpToken(bad), null);
  });

  // ── MCP clients ────────────────────────────────────────────────────
  const memoryClient = async (bearer: string | null) => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    const server = createHtdMcpServer({ bearer });
    await server.connect(b);
    const client = new Client({ name: 'htd-mcp-test', version: '0.0.0' });
    await client.connect(a);
    return client;
  };
  const route = (req: Request) => (req.method === 'POST' ? POST(req) : req.method === 'DELETE' ? DELETE() : GET());
  const httpClient = async (authorization?: string) => {
    const client = new Client({ name: 'htd-mcp-http-test', version: '0.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL('http://localhost:3000/api/mcp'), {
      requestInit: authorization ? { headers: { authorization } } : undefined,
      fetch: (url, init) => route(new Request(url, init)),
    });
    await client.connect(transport);
    return client;
  };
  const call = async (client: Client, name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as CallToolResult;

  const anonymous = await memoryClient(null);
  await check('tools/list: 7 tools, all read-only, closed world, output schemas, staff-only labels', async () => {
    const { tools } = await anonymous.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [...PUBLIC, ...PROTECTED].sort());
    for (const t of tools) {
      assert.equal(t.annotations?.readOnlyHint, true, t.name);
      assert.equal(t.annotations?.destructiveHint, false, t.name);
      assert.equal(t.annotations?.idempotentHint, true, t.name);
      assert.equal(t.annotations?.openWorldHint, false, t.name);
      assert(t.outputSchema, t.name + ' has output schema');
      assert.equal(/staff only/i.test(t.description ?? ''), PROTECTED.includes(t.name), t.name);
    }
  });
  await check('public tools return clean structured content; registration closed by default', async () => {
    for (const name of PUBLIC) {
      const args = name === 'get_registration_guide' ? { role: 'builder' } : {};
      const result = await call(anonymous, name, args);
      assert(!result.isError, name);
      assert(result.structuredContent, name);
      assert.equal(result.content[0]?.type, 'text');
      assertClean(name, result);
    }
    const info = await call(anonymous, 'get_event_info');
    const sc = info.structuredContent as { registration: { status: string }; facts: { key: string; status: string }[]; awards: { status: string }[] };
    assert.equal(sc.registration.status, 'closed');
    assert.equal(sc.facts.find((f) => f.key === 'venue')?.status, 'pending_written_approval');
    assert.equal(sc.facts.find((f) => f.key === 'date')?.status, 'organizer_selected');
    assert(sc.awards.length === 4 && sc.awards.every((a) => a.status === 'planned'));
    const mentorGuide = await call(anonymous, 'get_registration_guide', { role: 'mentor' });
    assertClean('mentor guide', mentorGuide);
    const g = mentorGuide.structuredContent as { urls: { event: string; tutorials: string }; registration: { status: string } };
    assert.deepEqual(g.urls, { event: '/event', tutorials: '/tutorials' });
    assert.equal(g.registration.status, 'closed');
    const bad = await call(anonymous, 'get_registration_guide', { role: 'judge' });
    assert(bad.isError);
  });
  await check('schedule: not published and never the legacy sample agenda', async () => {
    await db.insert(s.scheduleItems).values({ eventId: 'htd-2027', startsAt: '09:00', titleMn: 'Хуучин жишээ', titleEn: 'Old sample', position: 1 });
    await db.update(s.eventSettings).set({ schedulePublished: true }).where(eq(s.eventSettings.eventId, 'htd-2027'));
    const r = (await call(anonymous, 'get_schedule')).structuredContent as { published: boolean; items: unknown[]; status: string };
    assert.equal(r.published, false);
    assert.equal(r.status, 'not_published');
    assert.deepEqual(r.items, []);
  });
  await check('rules version and pending status', async () => {
    const r = (await call(anonymous, 'get_rules')).structuredContent as { version: string; status: string; rules: unknown[] };
    assert.equal(r.version, 'htd-2027-rules-draft');
    assert.equal(r.status, 'pending_approval');
    assert(r.rules.length >= 10);
  });
  await check('capacity summary aggregates', async () => {
    const r = (await call(anonymous, 'get_capacity_summary')).structuredContent;
    assert.deepEqual({ ...r, asOf: undefined }, {
      seats: { total: 150, accepted: 3, awaitingReview: 1, waitlist: 1, remaining: 147 },
      teams: { formed: 2, limit: 40 },
      mentors: { seatsFilled: 2, seatsTotal: 20 },
      schools: { approved: 2, perSchoolLimit: 8 },
      asOf: undefined,
    });
  });
  const denied = async (client: Client, label: string) => {
    for (const name of PROTECTED) {
      const r = await call(client, name);
      assert.equal(r.isError, true, `${label}: ${name}`);
      assert(!r.structuredContent, `${label}: ${name} has no data`);
      assert.match(JSON.stringify(r.content), /Authentication required/);
    }
  };
  await check('protected tools fail without token', () => denied(anonymous, 'anonymous'));
  await check('protected tools fail with expired token', async () => denied(await memoryClient(expired), 'expired'));
  await check('protected tools fail with revoked token', async () => denied(await memoryClient(revokedToken.token), 'revoked'));
  await check('protected tools fail with non-staff tokens', async () => {
    await denied(await memoryClient(outsiderToken), 'participant');
    await denied(await memoryClient(judgeToken), 'judge');
    await denied(await memoryClient(noTotpToken), 'no TOTP');
    await denied(await memoryClient(unverifiedToken), 'unverified');
  });
  await check('protected tools succeed with a valid organizer token', async () => {
    const staff = await memoryClient(valid.token);
    const ops = await call(staff, 'get_operations_summary');
    assert(!ops.isError);
    assertClean('operations', ops);
    assert.deepEqual({ ...ops.structuredContent, asOf: undefined }, {
      phase: 'CONCEPT',
      checkIn: { checkedIn: 2, checkedOut: 1, onSite: 1 },
      checklist: { done: 1, total: 3 },
      teams: 2,
      projectsSubmitted: 1,
      boothsAssigned: 1,
      judgingRounds: [{ name: 'EXPO', stage: 'expo', state: 'open', finalizedEvaluations: 3 }],
      asOf: undefined,
    });
    const cov = await call(staff, 'get_team_coverage_summary');
    assert(!cov.isError);
    assertClean('coverage', cov);
    assert.deepEqual({ ...cov.structuredContent, asOf: undefined }, {
      teams: { total: 2, withoutMentor: 1 },
      mentors: { active: 2, cap: 2, load: { zero: 1, one: 1, two: 0, overCap: 0 } },
      judging: [{ name: 'EXPO', stage: 'expo', state: 'open', requiredValidScores: 3, submittedProjects: 1, projectsAtMinimum: 1, projectsBelowMinimum: 0, recusals: 1 }],
      asOf: undefined,
    });
  });
  await check('suspended judges do not count toward coverage', async () => {
    const connected = await memoryClient(valid.token);
    await db.update(s.users).set({ disabledAt: new Date() }).where(eq(s.users.id, judges[0].id));
    const cov = await call(connected, 'get_team_coverage_summary');
    const ops = await call(connected, 'get_operations_summary');
    assert.equal((cov.structuredContent as { judging: {projectsBelowMinimum: number}[] }).judging[0].projectsBelowMinimum, 1);
    assert.equal((ops.structuredContent as { judgingRounds: {finalizedEvaluations: number}[] }).judgingRounds[0].finalizedEvaluations, 2);
    await db.update(s.users).set({ disabledAt: null }).where(eq(s.users.id, judges[0].id));
  });
  await check('organizer token stops working when the grant is removed', async () => {
    const connected = await memoryClient(valid.token);
    assert(!(await call(connected, 'get_operations_summary')).isError);
    await db.delete(s.scopedRoleGrants).where(and(eq(s.scopedRoleGrants.userId, organizer.id), eq(s.scopedRoleGrants.role, 'organizer')));
    await denied(connected, 'grant removed on existing connection');
    await db.insert(s.scopedRoleGrants).values({ userId: organizer.id, role: 'organizer', eventId: id });
  });
  await check('registration reports open only when every gate is open', async () => {
    await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_OPEN' }).where(eq(s.eventSettings.eventId, id));
    const status = async () => ((await call(anonymous, 'get_event_info')).structuredContent as { registration: { status: string } }).registration.status;
    assert.equal(await status(), 'closed'); // no open form
    await db.insert(s.osForms).values({ eventId: id, revision: 1, questions: [], policyVersion: 'TEST', policy: 'Synthetic', open: true });
    assert.equal(await status(), 'open'); // local-test interlock
    process.env.HTD_ENROLLMENT = 'closed';
    assert.equal(await status(), 'closed');
    process.env.HTD_ENROLLMENT = 'local-test';
    await db.update(s.osForms).set({ open: false }).where(eq(s.osForms.eventId, id));
    assert.equal(await status(), 'closed');
    await db.update(s.eventSettings).set({ lifecycle: 'CONCEPT' }).where(eq(s.eventSettings.eventId, id));
  });

  // ── HTTP route (real Next route handler, SDK Streamable HTTP client) ──
  await check('HTTP: GET/DELETE are 405, cross-origin POST is 403', async () => {
    const get = await GET();
    assert.equal(get.status, 405);
    assert.equal((await get.json()).jsonrpc, '2.0');
    assert.equal((await DELETE()).status, 405);
    const cross = await POST(new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example', 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }));
    assert.equal(cross.status, 403);
  });
  await check('HTTP: anonymous client lists 7 tools, public works, protected denied', async () => {
    const client = await httpClient();
    assert.equal((await client.listTools()).tools.length, 7);
    const info = await call(client, 'get_event_info');
    assert.equal((info.structuredContent as { registration: { status: string } }).registration.status, 'closed');
    assertClean('http info', info);
    await denied(client, 'http anonymous');
    await client.close();
  });
  await check('HTTP: malformed and revoked bearer denied, valid bearer allowed', async () => {
    const malformed = await httpClient('Bearer not-a-token');
    await denied(malformed, 'http malformed');
    assert(!(await call(malformed, 'get_rules')).isError);
    await malformed.close();
    const revoked = await httpClient('Bearer ' + revokedToken.token);
    await denied(revoked, 'http revoked');
    await revoked.close();
    const staff = await httpClient('Bearer ' + valid.token);
    const ops = await call(staff, 'get_operations_summary');
    assert(!ops.isError && ops.structuredContent);
    assertClean('http operations', ops);
    await staff.close();
  });

  console.log(`\nMCP tests passed: ${passed} checks, 0 failed`);
  process.exit(0);
}

main().catch((err) => {
  console.error('MCP tests FAILED after', passed, 'passing checks');
  console.error(err);
  process.exit(1);
});
