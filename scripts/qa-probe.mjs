// One-off probe: sign in as a fixture and evaluate an expression on a page.
// Usage: node scripts/qa-probe.mjs <who|-> <path> "<js expression>" [width] [height]
import { chromium } from '@playwright/test';
const [who, path, expr, w = '1440', h = '900'] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://localhost:3230';
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: Number(w), height: Number(h) } });
if (who !== '-') await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: `${who}@fixtures.htd.test`, password: process.env.FIXTURE_PASSWORD || 'fixture-test-password' } });
const p = await ctx.newPage();
await p.goto(BASE + path, { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(expr), null, 1));
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
await b.close();
