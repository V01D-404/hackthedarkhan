// Visual QA for the public experience: captures intermediate animation frames, every scene and the
// menu / page transition at several widths, and measures the WebGL frame rate.
// Usage: node scripts/qa-signal.mjs [baseUrl] [part,part…]   parts: opening hero scenes menu transition perf reduced
// Output: qa/screens/signal/*.png
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3027';
const PARTS = new Set((process.argv[3] || 'opening,hero,scenes,menu,transition,perf,reduced').split(','));
const OUT = 'qa/screens/signal';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : { channel: 'msedge' });
const errors = [];
async function open(width, height, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${width}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/hmr|WebSocket/.test(m.text()) && errors.push(`${width}: ${m.text().slice(0, 200)}`));
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const settle = (page, ms = 2600) => page.waitForTimeout(ms);

// warm the dev server so timings below are not compile time
{
  const { ctx, page } = await open(1440, 900);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.goto(BASE + '/tracks', { waitUntil: 'networkidle' });
  await ctx.close();
}

if (PARTS.has('opening')) {
  const { ctx, page } = await open(1440, 900);
  await page.goto(BASE + '/', { waitUntil: 'commit' });
  for (let i = 0; i < 400; i++) {
    if (await page.evaluate(() => document.documentElement.classList.contains('signal-on')).catch(() => false)) break;
    await page.waitForTimeout(25);
  }
  const t0 = Date.now();
  for (const ms of [0, 150, 300, 450, 600, 800, 1000, 1300, 1700, 2400]) {
    const wait = ms - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    await shot(page, `opening-${String(ms).padStart(4, '0')}`);
  }
  await ctx.close();
}

if (PARTS.has('hero')) {
  for (const [w, h] of [[360, 760], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) {
    const { ctx, page } = await open(w, h);
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await settle(page);
    await shot(page, `hero-${w}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) errors.push(`${w}: horizontal overflow ${overflow}px`);
    await ctx.close();
  }
}

if (PARTS.has('scenes')) {
  for (const [w, h] of [[1440, 900], [390, 844], [768, 1024]]) {
    const { ctx, page } = await open(w, h);
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await settle(page, 2200);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const steps = w === 768 ? 8 : 16;
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.round((total * i) / steps));
      await page.waitForTimeout(900);
      await shot(page, `scene-${w}-${String(i).padStart(2, '0')}`);
    }
    if (w === 1440) {
      // track selection changes the exhibited ray
      await page.locator('#tracks').scrollIntoViewIfNeeded();
      await page.evaluate(() => document.querySelector('#tracks').closest('section').scrollIntoView({ behavior: 'instant' }));
      await page.getByRole('button', { name: /Invention/ }).click();
      await page.waitForTimeout(1200);
      await shot(page, 'tracks-1440-engineering');
      await page.getByRole('button', { name: /Open Innovation/ }).click();
      await page.waitForTimeout(1200);
      await shot(page, 'tracks-1440-open');
    }
    await ctx.close();
  }
}

if (PARTS.has('menu')) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { ctx, page } = await open(w, h);
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await settle(page, 2000);
    await page.locator('button[aria-controls="site-menu"]').click();
    const t0 = Date.now();
    for (const ms of [120, 260, 420, 900]) {
      const wait = ms - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
      await shot(page, `menu-${w}-${String(ms).padStart(3, '0')}`);
    }
    if (w === 1440) {
      await page.locator('#site-menu .sm-link').nth(3).hover();
      await page.waitForTimeout(800);
      await shot(page, 'menu-1440-hover-schedule');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await shot(page, `menu-${w}-closing`);
    await ctx.close();
  }
}

if (PARTS.has('transition')) {
  const { ctx, page } = await open(1440, 900);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await settle(page, 2000);
  await page.getByRole('navigation', { name: 'Үндсэн цэс' }).getByRole('link', { name: 'Чиглэлүүд' }).click();
  const t0 = Date.now();
  for (const ms of [120, 260, 420, 620, 800, 1300]) {
    const wait = ms - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    await shot(page, `transition-${String(ms).padStart(4, '0')}`);
  }
  console.log('after transition url:', page.url());
  await page.goBack();
  await page.waitForTimeout(1500);
  console.log('after back url:', page.url(), 'burst phase:', await page.locator('.burst:not(.burst-menu)').getAttribute('data-phase'));
  await ctx.close();
}

if (PARTS.has('perf')) {
  const { ctx, page } = await open(1440, 900);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await settle(page, 3000);
  const fps = await page.evaluate(
    () =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const tick = () => {
          n++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
          else res(Math.round((n * 1000) / (performance.now() - t0)));
        };
        requestAnimationFrame(tick);
      }),
  );
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl2');
    const ext = c && c.getExtension('WEBGL_debug_renderer_info');
    return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  console.log(`perf: ${fps} fps over 3 s at 1440x900 · renderer: ${gl}`);
  await ctx.close();
}

if (PARTS.has('reduced')) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { ctx, page } = await open(w, h, { reducedMotion: 'reduce' });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await shot(page, `reduced-${w}`);
    await ctx.close();
  }
}

await browser.close();
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'no console errors');
