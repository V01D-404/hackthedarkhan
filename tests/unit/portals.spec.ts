import { expect, test } from '@playwright/test';
import { PORTALS, hostRedirects, portalForHost, portalForPath, portalHref, roleHome } from '../../src/lib/portals';

test('portal paths are exact segment matches and hosts are allowlisted', () => {
  expect(portalForPath('/builder/team')).toBe('participant');
  expect(portalForPath('/judge?next=/admin')).toBe('judge');
  expect(portalForPath('/judgement')).toBeUndefined();
  expect(portalForPath('//evil.example')).toBeUndefined();
  expect(portalForHost('judge.hackthedarkhan.xyz.evil.example')).toBeUndefined();
  expect(portalForHost('random.hackthedarkhan.xyz')).toBeUndefined();
});
test('canonical navigation preserves query/hash and does not affect previews', () => {
  expect(portalHref('/judge', PORTALS.public.host, true)).toBe('https://judge.hackthedarkhan.xyz/judge');
  expect(portalHref('/login?next=%2Fjudge', PORTALS.judge.host, true)).toBe('https://login.hackthedarkhan.xyz/login?next=%2Fjudge');
  expect(portalHref('/account#security', PORTALS.admin.host, true)).toBe('https://login.hackthedarkhan.xyz/account#security');
  expect(portalHref('/builder/team', PORTALS.participant.host, true)).toBe('/builder/team');
  expect(portalHref('/judge', 'preview.vercel.app', true)).toBe('/judge');
  expect(portalHref('/judge', PORTALS.public.host, false)).toBe('/judge');
  expect(portalHref('/api/state', PORTALS.public.host, true)).toBe('/api/state');
});
test('each portal root has its own entry and rules never redirect a canonical path to itself', () => {
  const rules = hostRedirects();
  expect(rules.some((r) => r.source === '/' && r.destination === '/judge')).toBe(true);
  expect(rules.some((r) => r.source === '/judge/:path*' && r.has[0].value === 'judge\\.hackthedarkhan\\.xyz')).toBe(false);
  expect(roleHome(['judge'])).toBe('/judge');
  expect(roleHome(['organizer','admin'])).toBe('/admin');
  expect(roleHome(['applicant'])).toBe('/workspace');
});
