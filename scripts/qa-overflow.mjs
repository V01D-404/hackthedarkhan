// Lists the elements that stick out past the viewport on a page (to find the cause of horizontal overflow).
// Usage: node scripts/qa-overflow.mjs <who|-|new> <path> <width>
import { chromium } from '@playwright/test';
const [who, path, w] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://localhost:3230';
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: Number(w), height: 900 } });
if (who === 'new') {
  const email = `qa.${Date.now()}@example.org`;
  await ctx.request.post(`${BASE}/api/auth/register`, { data: { email, password: 'synthetic-password-1', displayName: 'QA Synthetic' } });
  const admin = await b.newContext();
  await admin.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@htd.test', password: 'admin-test-password-1' } });
  const { outbox } = await (await admin.request.get(`${BASE}/api/admin/outbox`)).json();
  await ctx.request.post(`${BASE}/api/auth/verify`, { data: { token: /token=([\w-]+)/.exec(outbox.find((m) => m.to === email).body)[1] } });
} else if (who !== '-') await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: `${who}@fixtures.htd.test`, password: 'fixture-test-password' } });
const p = await ctx.newPage();
await p.goto(BASE + path, { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
const out = await p.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  return [...document.querySelectorAll('body *')]
    .map((e) => ({ e, r: e.getBoundingClientRect() }))
    .filter(({ e, r }) => r.right > vw + 1 && r.width > 0 && !e.closest('#site-menu'))
    .slice(0, 12)
    .map(({ e, r }) => `${e.tagName}.${String(e.className).slice(0, 70)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
});
console.log(out.join('\n') || 'nothing sticks out');
await b.close();
