// Visual QA for the inner public pages (about, tracks, schedule, faq): hero + scroll steps at several
// widths, horizontal-overflow check, console errors.
// Usage: node scripts/qa-pages.mjs [baseUrl] [page,page…] [width,width…]
// Output: qa/screens/pages/*.png
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3027';
const PAGES = (process.argv[3] || 'about,tracks,schedule,faq').split(',');
const SIZES = { 360: 760, 390: 844, 768: 1024, 1024: 768, 1440: 900, 1920: 1080 };
const WIDTHS = (process.argv[4] || '1440,390,768').split(',').map(Number);
const OUT = 'qa/screens/pages';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
for (const name of PAGES) {
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: SIZES[w] }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${name} ${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/hmr|WebSocket/.test(m.text()) && errors.push(`${name} ${w}: ${m.text().slice(0, 200)}`));
    await page.goto(`${BASE}/${name}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2800);
    await page.screenshot({ path: `${OUT}/${name}-${w}-00.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) errors.push(`${name} ${w}: horizontal overflow ${overflow}px`);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const steps = Math.min(14, Math.max(4, Math.ceil(total / (SIZES[w] * 0.8))));
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.round((total * i) / steps));
      await page.waitForTimeout(1100);
      await page.screenshot({ path: `${OUT}/${name}-${w}-${String(i).padStart(2, '0')}.png` });
    }
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'no console errors, no overflow');
