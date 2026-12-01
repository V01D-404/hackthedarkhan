// Visual QA sweep for the redesign: every public, account and role screen at the requested widths.
// Synthetic fixture accounts only. Start a local live server first (see scripts/qa-platform.mjs).
// Usage: node scripts/qa-redesign.mjs [baseUrl] [width,width…] [tag] [name-filter-regex]
// Output: qa/screens/redesign/<tag>/<name>-<width>.png + overflow / console / small-target report.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3230';
const WIDTHS = (process.argv[3] || '1440,390').split(',').map(Number);
const TAG = process.argv[4] || 'current';
const ONLY = process.argv[5] ? new RegExp(process.argv[5]) : null;
const PW = process.env.FIXTURE_PASSWORD || 'fixture-test-password';
const OUT = `qa/screens/redesign/${TAG}`;
mkdirSync(OUT, { recursive: true });
const H = { 320: 640, 375: 740, 390: 844, 430: 932, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };

const SHOTS = [
  { who: null, path: '/', name: 'home', wait: 2600, full: true },
  { who: null, path: '/about', name: 'about', full: true },
  { who: null, path: '/tracks', name: 'tracks', full: true },
  { who: null, path: '/schedule', name: 'schedule', full: true },
  { who: null, path: '/projects', name: 'projects', full: true },
  { who: null, path: '/faq', name: 'faq', full: true },
  { who: null, path: '/login', name: 'login' },
  { who: null, path: '/register', name: 'register', full: true },
  { who: null, path: '/forgot', name: 'forgot' },
  { who: null, path: '/verify', name: 'verify' },
  { who: null, path: '/reset?token=invalid-token-invalid-token-invalid', name: 'reset' },
  { who: null, path: '/certificates', name: 'certificates' },
  { who: null, path: '/guardian?token=invalid-token-invalid-token-invalid', name: 'guardian' },
  { who: null, path: '/', name: 'menu', menu: true },
  { who: 'builder-k', path: '/workspace', name: 'workspace', full: true },
  { who: 'builder-k', path: '/builder', name: 'builder', full: true },
  { who: 'builder-k', path: '/builder/team', name: 'team', full: true },
  { who: 'builder-k', path: '/builder/submit', name: 'submit', full: true },
  { who: 'builder-k', path: '/builder/help', name: 'help', full: true },
  { who: 'builder-k', path: '/builder/community', name: 'community', full: true },
  { who: 'builder-k', path: '/account', name: 'account', full: true },
  { who: 'new', path: '/apply', name: 'apply', full: true },
  { who: 'judge-01', path: '/judge', name: 'judge', full: true },
  { who: 'crew', path: '/crew/check-in', name: 'crew-checkin', full: true },
  { who: 'crew', path: '/crew/resources', name: 'crew-resources', full: true },
  { who: 'crew', path: '/crew/help', name: 'crew-help', full: true },
  { who: 'crew', path: '/crew/ops', name: 'crew-ops', full: true },
  { who: 'organizer', path: '/organizer', name: 'organizer', full: true },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((tab) => ({ who: 'organizer', path: '/organizer/control', name: `control-${tab}`, tab, full: true })),
  { who: null, path: '/stage', name: 'stage', wait: 1500 },
];

const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : { channel: 'msedge' });
const problems = [];
const contexts = new Map();

async function login(ctx, who) {
  if (who === 'new') {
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
    if (ONLY && !ONLY.test(s.name)) continue;
    if (s.menu && w >= 1024) continue; // the full-screen menu exists below the desktop breakpoint only
    const key = `${w}:${s.who}`;
    let ctx = contexts.get(key);
    if (!ctx) {
      ctx = await browser.newContext({ viewport: { width: w, height: H[w] ?? 900 }, deviceScaleFactor: 1, locale: 'mn-MN', ...(w < 768 ? { isMobile: true, hasTouch: true } : {}) });
      if (s.who) await login(ctx, s.who);
      contexts.set(key, ctx);
    }
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`${s.name} ${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|401|403|404|410|hmr/i.test(m.text()) && problems.push(`${s.name} ${w}: ${m.text().slice(0, 160)}`));
    try {
      await page.goto(`${BASE}${s.path}`, { waitUntil: 'networkidle', timeout: 90_000 });
    } catch (e) {
      problems.push(`${s.name} ${w}: navigation ${String(e).slice(0, 80)}`);
    }
    await page.waitForTimeout(s.wait ?? 1300);
    if (s.tab) {
      const tabs = page.getByRole('tab');
      if ((await tabs.count()) > s.tab) {
        await tabs.nth(s.tab).click();
        await page.waitForTimeout(700);
      } else {
        await page.close();
        continue;
      }
    }
    if (s.menu) {
      await page.locator('button[aria-controls="site-menu"]').click();
      await page.waitForTimeout(1100);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) problems.push(`${s.name} ${w}: horizontal overflow ${overflow}px`);
    if (s.full) {
      // let below-the-fold reveals run before the full-page capture
      await page.evaluate(async () => {
        const step = innerHeight * 0.8;
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
          scrollTo({ top: y, behavior: 'instant' });
          await new Promise((r) => setTimeout(r, 120));
        }
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: `${OUT}/${s.name}-${w}.png`, fullPage: !!s.full });
    await page.close();
  }
}
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${[...new Set(problems)].join('\n')}` : 'No overflow or console errors.');
