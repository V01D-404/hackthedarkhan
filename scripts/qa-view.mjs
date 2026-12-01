// Viewport (not full-page) captures at a scroll position, for checking the fixed WebGL canvas.
// Usage: node scripts/qa-view.mjs <url> <out.png> [width] [height] [scrollY] [waitMs]
import { chromium } from '@playwright/test';
const [url, out, w = '1440', h = '900', y = '0', wait = '2800'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: Number(w), height: Number(h) }, ...(Number(w) < 768 ? { isMobile: true, hasTouch: true } : {}) });
await p.goto(url, { waitUntil: 'networkidle' });
await p.waitForTimeout(Number(wait));
if (Number(y)) {
  await p.evaluate((top) => scrollTo({ top, behavior: 'instant' }), Number(y));
  await p.waitForTimeout(1200);
}
await p.screenshot({ path: out });
await b.close();
