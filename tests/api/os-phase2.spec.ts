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
