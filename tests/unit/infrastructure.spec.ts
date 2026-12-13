import { expect, test } from '@playwright/test';
import { eq, sql } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { hashToken, newToken } from '../../src/server/auth/password';
import { exchangeHandoff, issueHandoff } from '../../src/server/auth/workspace-session';
import { getDb, schema } from '../../src/server/db/client';
import { canEnterWorkspace, ORGANIZATION_HOST } from '../../src/server/portal-hosts';
import { verificationMail } from '../../src/server/email-templates';
import { proxy } from '../../src/proxy.live';

const app = 'app.hackthedarkhan.xyz';
const judge = 'judge.hackthedarkhan.xyz';

test('workspace handoffs bind the verifier and hostname, expire, and redeem only once', async () => {
  process.env.PGLITE_DIR = 'memory://';
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({
    email: 'handoff@synthetic.test', passwordHash: 'unused',
  }).returning();
  const [source] = await db.insert(schema.sessions).values({
    userId: user.id, tokenHash: hashToken(newToken()), expiresAt: new Date(Date.now() + 120_000),
  }).returning();
  const verifier = newToken();
  const code = (await issueHandoff(source.id, app, hashToken(verifier)))!;
  const expired = (await issueHandoff(source.id, app, hashToken(verifier)))!;
  await db.update(schema.workspaceSessions).set({ expiresAt: new Date(0) })
    .where(eq(schema.workspaceSessions.codeHash, hashToken(expired)));

  expect(await exchangeHandoff(app, expired, verifier)).toBeNull();
  expect(await exchangeHandoff(judge, code, verifier)).toBeNull();
  expect(await exchangeHandoff(app, code, newToken())).toBeNull();
  const results = await Promise.all([exchangeHandoff(app, code, verifier), exchangeHandoff(app, code, verifier)]);
  const successful = results.filter((result) => result !== null);
  expect(successful).toHaveLength(1);
  expect(successful[0].expiresAt).toEqual(source.expiresAt);
  const rows = await db.select().from(schema.workspaceSessions)
    .where(eq(schema.workspaceSessions.tokenHash, hashToken(successful[0].token)));
  expect(rows[0].host).toBe(app);

  const protectedTables = await db.execute(sql`select relrowsecurity from pg_class where oid = 'public.workspace_sessions'::regclass`);
  expect(protectedTables).toMatchObject({ rows: [{ relrowsecurity: true }] });
  await db.delete(schema.sessions).where(eq(schema.sessions.id, source.id));
  expect(await db.select().from(schema.workspaceSessions)).toHaveLength(0);
  expect(await exchangeHandoff(app, code, verifier)).toBeNull();
});

test('exact host routing retains legacy paths and exposes only health on the public service hosts', () => {
  const before = process.env.HTD_PORTAL_ROUTING;
  process.env.HTD_PORTAL_ROUTING = '1';
  const request = (host: string, path: string, method = 'GET') => new NextRequest('https://' + host + path, {
    method, headers: { host, 'x-forwarded-host': app },
  });
  try {
    expect(proxy(request('unassigned.hackthedarkhan.xyz', '/')).status).toBe(421);
    expect(proxy(request('www.hackthedarkhan.xyz', '/about?ref=x')).headers.get('location')).toBeNull();
    expect(proxy(request('org.hackthedarkhan.xyz', '/organizer?ref=x')).headers.get('location'))
      .toBe('https://organization.hackthedarkhan.xyz/organizer?ref=x');
    expect(proxy(request('admin.hackthedarkhan.xyz', '/admin')).headers.get('location'))
      .toBe('https://admin.hackthedarkhan.xyz/organizer/control');
    expect(proxy(request(app, '/login')).headers.get('location')).toBe('https://' + app + '/api/sso/start');
    expect(proxy(request(app, '/api/auth/login', 'POST')).status).toBe(404);
    expect(proxy(request(ORGANIZATION_HOST, '/')).headers.get('location'))
      .toBe('https://' + ORGANIZATION_HOST + '/organizer');
    expect(proxy(request(ORGANIZATION_HOST, '/organizer')).headers.get('location'))
      .toBe('https://' + ORGANIZATION_HOST + '/api/sso/start');
    expect(proxy(request(ORGANIZATION_HOST, '/register')).status).toBe(404);
    expect(proxy(request(ORGANIZATION_HOST, '/api/auth/register', 'POST')).status).toBe(404);
    expect(proxy(request('login.hackthedarkhan.xyz', '/register')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request('www.hackthedarkhan.xyz', '/register?invite=1')).headers.get('location'))
      .toBe('https://login.hackthedarkhan.xyz/register?invite=1');
    expect(proxy(request('www.hackthedarkhan.xyz', '/verify?token=synthetic')).headers.get('location'))
      .toBe('https://login.hackthedarkhan.xyz/verify?token=synthetic');
    expect(proxy(request('login.hackthedarkhan.xyz', '/builder')).headers.get('location'))
      .toBe('https://login.hackthedarkhan.xyz/api/sso/home');
    expect(proxy(request('www.hackthedarkhan.xyz', '/api/auth/register', 'POST')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request('api.hackthedarkhan.xyz', '/v1/health')).headers.get('x-middleware-rewrite'))
      .toBe('https://api.hackthedarkhan.xyz/api/v1/health');
    expect(proxy(request('status.hackthedarkhan.xyz', '/api/state')).status).toBe(404);
    expect(proxy(request('hackthedarkhan.vercel.app', '/builder')).headers.get('location'))
      .toBe('https://www.hackthedarkhan.xyz/builder');
    const oldEmail = proxy(request('hackthedarkhan.vercel.app', '/verify?token=synthetic-token'));
    expect(oldEmail.status).toBe(307);
    expect(oldEmail.headers.get('location')).toBe('https://www.hackthedarkhan.xyz/verify?token=synthetic-token');
    expect(oldEmail.headers.get('referrer-policy')).toBe('no-referrer');
    expect(proxy(request('hackthedarkhan.vercel.app', '/api/health')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request('login.hackthedarkhan.xyz', '/login')).headers.get('location')).toBeNull();
    expect(proxy(request('live.hackthedarkhan.xyz', '/')).headers.get('location')).toBe('https://live.hackthedarkhan.xyz/stage');
  } finally {
    if (before === undefined) delete process.env.HTD_PORTAL_ROUTING;
    else process.env.HTD_PORTAL_ROUTING = before;
  }
});

test('in event mode the live host opens the stage leaderboard (there is no /results index)', () => {
  const before = { routing: process.env.HTD_PORTAL_ROUTING, event: process.env.NEXT_PUBLIC_HTD_2027 };
  process.env.HTD_PORTAL_ROUTING = '1';
  process.env.NEXT_PUBLIC_HTD_2027 = '1';
  const host = 'live.hackthedarkhan.xyz';
  try {
    const res = proxy(new NextRequest('https://' + host + '/', { headers: { host } }));
    expect(res.headers.get('location')).toBe('https://' + host + '/stage/leaderboard');
  } finally {
    if (before.routing === undefined) delete process.env.HTD_PORTAL_ROUTING;
    else process.env.HTD_PORTAL_ROUTING = before.routing;
    if (before.event === undefined) delete process.env.NEXT_PUBLIC_HTD_2027;
    else process.env.NEXT_PUBLIC_HTD_2027 = before.event;
  }
});

test('portal admission requires the actual role, verified email and a non-pending staff MFA session', () => {
  const user = { emailVerified: true, mfa: { staffPending: false } };
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['organizer'] })).toBe(true);
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['applicant', 'judge'] })).toBe(false);
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['admin'] })).toBe(false);
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['admin', 'organizer'] })).toBe(true);
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['organizer'], emailVerified: false })).toBe(false);
  expect(canEnterWorkspace(ORGANIZATION_HOST, { ...user, roles: ['organizer'], mfa: { staffPending: true } })).toBe(false);
  expect(canEnterWorkspace(judge, { ...user, roles: ['organizer'] })).toBe(false);
  expect(canEnterWorkspace(judge, { ...user, roles: ['judge'] })).toBe(true);
  expect(canEnterWorkspace(app, { ...user, roles: ['applicant'] })).toBe(true);
  expect(canEnterWorkspace('admin.hackthedarkhan.xyz', { ...user, roles: ['admin'] })).toBe(true);
});

test('signup verification email has just one link and needs no inline logo attachment', () => {
  const url = 'https://www.hackthedarkhan.xyz/verify?token=synthetic';
  for (const locale of ['mn', 'en'] as const) {
    const mail = verificationMail('test@fixture.invalid', url, locale);
    expect(mail.html).toBeUndefined();
    expect(mail.text.split(url)).toHaveLength(2);
  }
});

test('V2 canonical redirects preserve account routes and the management-only reference page', () => {
  const request = (host: string, path: string) => new NextRequest('https://' + host + path, { headers: { host } });
  const originalRouting = process.env.HTD_PORTAL_ROUTING;
  const originalV2 = process.env.NEXT_PUBLIC_HTD_2027;
  process.env.HTD_PORTAL_ROUTING = '1';
  process.env.NEXT_PUBLIC_HTD_2027 = '1';
  try {
    expect(proxy(request('www.hackthedarkhan.xyz', '/apply')).headers.get('location'))
      .toBe('https://www.hackthedarkhan.xyz/event');
    expect(proxy(request('www.hackthedarkhan.xyz', '/apply/reference')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request(ORGANIZATION_HOST, '/organizer')).headers.get('location'))
      .toBe('https://org.hackthedarkhan.xyz/organizer');
    expect(proxy(request('org.hackthedarkhan.xyz', '/')).headers.get('location')).toBe('https://org.hackthedarkhan.xyz/event');
    expect(proxy(request('org.hackthedarkhan.xyz', '/register')).status).toBe(404);
    // Role hosts never answer the legacy global-role APIs; the public read model stays reachable.
    expect(proxy(request(judge, '/api/ops/organizer')).status).toBe(404);
    expect(proxy(request('checkin.hackthedarkhan.xyz', '/api/export/registrations')).status).toBe(404);
    expect(proxy(request(judge, '/api/ops/public')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request(judge, '/api/v2/events/darkhan-os-2027/judge-work')).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request('www.hackthedarkhan.xyz', '/verify?token=synthetic')).headers.get('location'))
      .toBe('https://login.hackthedarkhan.xyz/verify?token=synthetic');
    expect(proxy(request('status.hackthedarkhan.xyz', '/incidents')).headers.get('x-middleware-rewrite'))
      .toBe('https://status.hackthedarkhan.xyz/api/v2/status');
  } finally {
    if (originalRouting === undefined) delete process.env.HTD_PORTAL_ROUTING;
    else process.env.HTD_PORTAL_ROUTING = originalRouting;
    if (originalV2 === undefined) delete process.env.NEXT_PUBLIC_HTD_2027;
    else process.env.NEXT_PUBLIC_HTD_2027 = originalV2;
  }
});
