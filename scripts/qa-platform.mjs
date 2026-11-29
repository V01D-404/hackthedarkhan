// Visual QA for the live platform screens (synthetic fixture accounts only).
// Start a live server first, e.g.:
//   NEXT_PUBLIC_APP_MODE=live PGLITE_DIR=memory:// SEED_FIXTURES=1 FIXTURE_PASSWORD=fixture-test-password \
//   ADMIN_EMAIL=admin@htd.test ADMIN_PASSWORD=admin-test-password-1 HTD_ACCOUNT_CREATION=local-test \
//   HTD_ENROLLMENT=local-test APP_URL=http://localhost:3200 npx next start -p 3200
// Usage: node scripts/qa-platform.mjs [baseUrl] [width,width…]
// Output: qa/screens/platform/*.png, plus overflow / console-error report on stdout.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3200';
const WIDTHS = (process.argv[3] || '1440,390').split(',').map(Number);
const PW = process.env.FIXTURE_PASSWORD || 'fixture-test-password';
const OUT = 'qa/screens/platform';
mkdirSync(OUT, { recursive: true });
const H = { 390: 844, 768: 1024, 1440: 900 };

const SHOTS = [
  { who: null, path: '/', name: 'home', wait: 3500 },
  { who: null, path: '/login', name: 'login', wait: 2500 },
  { who: null, path: '/register', name: 'register' },
  { who: null, path: '/stage', name: 'stage', wait: 1500 },
  { who: null, path: '/certificates', name: 'certificates' },
  { who: null, path: '/guardian?token=invalid-token-invalid-token-invalid', name: 'guardian-invalid' },
  { who: 'builder-k', path: '/builder', name: 'builder', full: true },
  { who: 'builder-k', path: '/builder/community', name: 'community' },
  { who: 'builder-k', path: '/builder/submit', name: 'submit', full: true },
  { who: 'builder-k', path: '/account', name: 'account', full: true },
  { who: 'judge-01', path: '/judge', name: 'judge', full: true },
  { who: 'crew', path: '/crew/ops', name: 'crew-ops', full: true },
  { who: 'organizer', path: '/organizer/control', name: 'control-matching', full: true },
  { who: 'organizer', path: '/organizer/control', name: 'control-people', tab: 1, full: true },
  { who: 'organizer', path: '/organizer/control', name: 'control-judging', tab: 2, full: true },
  { who: 'organizer', path: '/organizer/control', name: 'control-ops', tab: 3 },
  { who: 'organizer', path: '/organizer/control', name: 'control-partners', tab: 4 },
  { who: 'organizer', path: '/organizer/control', name: 'control-finance', tab: 5 },
  { who: 'organizer', path: '/organizer/control', name: 'control-settings', tab: 7, full: true },
  { who: 'new', path: '/apply', name: 'apply', full: true },
];

const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {});
const problems = [];
const contexts = new Map();

async function login(ctx, who) {
  if (who === 'new') {
    // A synthetic, verified participant with no registration yet (via the admin outbox in local mode).
    const email = `qa.${Date.now()}@example.org`;
    await ctx.request.post(`${BASE}/api/auth/register`, { data: { email, password: 'synthetic-password-1', displayName: 'QA Synthetic' } });
    const admin = await browser.newContext();
    await admin.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@htd.test', password: 'admin-test-password-1' } });
    const { outbox } = await (await admin.request.get(`${BASE}/api/admin/outbox`)).json();
    const token = /token=([\w-]+)/.exec(outbox.find((m) => m.to === email).body)[1];
    await admin.close();
    await ctx.request.post(`${BASE}/api/auth/verify`, { data: { token } });
    return;
  }
  const r = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: `${who}@fixtures.htd.test`, password: PW } });
  if (!r.ok()) problems.push(`login ${who}: ${r.status()}`);
}

for (const w of WIDTHS) {
  for (const s of SHOTS) {
    const key = `${w}:${s.who}`;
    let ctx = contexts.get(key);
    if (!ctx) {
      ctx = await browser.newContext({ viewport: { width: w, height: H[w] ?? 900 }, deviceScaleFactor: 1, locale: 'mn-MN' });
      if (s.who) await login(ctx, s.who);
      contexts.set(key, ctx);
    }
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`${s.name} ${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|401|403|404/.test(m.text()) && problems.push(`${s.name} ${w}: ${m.text().slice(0, 160)}`));
    await page.goto(`${BASE}${s.path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(s.wait ?? 1200);
    if (s.tab) {
      await page.getByRole('tab').nth(s.tab).click();
      await page.waitForTimeout(500);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) problems.push(`${s.name} ${w}: horizontal overflow ${overflow}px`);
    await page.screenshot({ path: `${OUT}/${s.name}-${w}.png`, fullPage: !!s.full });
    await page.close();
  }
}
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No overflow or console errors.');
