import { expect, test } from '@playwright/test';
import { ADMIN, anon, signIn } from './helpers';

test('V2 HTTP routes enforce account and activation boundaries', async () => {
  const guest = await anon();
  const base = '/api/v2/os';
  expect((await guest.ctx.get(base + '/me')).status()).toBe(401);
  expect((await guest.ctx.get('/api/v2/events/unknown/enrollment')).status()).toBe(404);
  expect((await guest.ctx.get('/api/v2/events/unknown/certificate-validation?code=AAAAAAAAAAAAAAAAAAAAAAAA')).status()).toBe(404);

  const legacyAdmin = await signIn(ADMIN.email, ADMIN.password);
  const me = await legacyAdmin.ctx.get(base + '/me');
  expect(me.status()).toBe(200);
  expect((await me.json()).item).toMatchObject({ founder: false, mfa: false, grants: [] });
  expect((await (await legacyAdmin.ctx.get(base + '/events')).json()).items).toEqual([]);
  const data = { slug: 'unauthorized-org', name: 'Unauthorized' };
  expect((await legacyAdmin.ctx.post(base + '/organizations', { data })).status()).toBe(403);
  const crossSite = await legacyAdmin.ctx.post(base + '/organizations', { data, headers: { origin: 'https://example.test' } });
  expect(crossSite.status()).toBe(403);
  expect((await crossSite.json()).code).toBe('bad_origin');
  expect((await legacyAdmin.ctx.get(base + '/roles?kind=platform')).status()).toBe(403);
});

test('event realtime feeds apply publication and scoped permissions before streaming', async () => {
  const base = '/api/v2/events/htd-2027/stream/';
  const guest = await anon();
  expect((await guest.ctx.get(base + 'stage')).status()).toBe(404);
  expect((await guest.ctx.get('/api/v2/events/missing/stream/stage')).status()).toBe(404);
  expect((await guest.ctx.get(base + 'live-operations')).status()).toBe(401);
  expect((await guest.ctx.get(base + 'mentor-bookings')).status()).toBe(401);
  expect((await guest.ctx.get(base + 'stage', { headers: { 'sec-fetch-site': 'cross-site' } })).status()).toBe(403);

  const legacyAdmin = await signIn(ADMIN.email, ADMIN.password);
  expect((await legacyAdmin.ctx.get(base + 'live-operations')).status()).toBe(404);
  expect((await legacyAdmin.ctx.get(base + 'mentor-bookings')).status()).toBe(404);
});

test('private binary and automation routes deny anonymous or incorrect credentials', async () => {
  const { ctx } = await anon();
  const path = '/api/v2/chat/attachments/1?channelId=synthetic';
  expect((await ctx.get(path)).status()).toBe(401);
  expect((await ctx.post(path, { headers: { 'content-type': 'image/png' }, data: Buffer.alloc(1) })).status()).toBe(401);
  const health = '/api/internal/component-health';
  const worker = '/api/internal/notification-delivery';
  expect((await ctx.get(health)).status()).toBe(404);
  expect((await ctx.post(worker)).status()).toBe(404);
  expect((await ctx.get('/api/v2/events/synthetic/stream/results')).status()).toBe(400);
});
