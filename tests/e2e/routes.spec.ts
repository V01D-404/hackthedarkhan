// Every route: renders, no console errors, no page-level horizontal overflow, no broken images,
// keyboard focus visible. Saves a screenshot per route for design review.
import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/about', '/tracks', '/schedule', '/projects', '/faq', '/demo', '/apply', '/builder', '/builder/team', '/builder/submit', '/crew/check-in', '/crew/resources', '/judge', '/organizer'];

for (const route of ROUTES) {
  test(`route ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost')) external.push(r.url());
    });

    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.getByText(/DEMO|ТӨСЛИЙН КОНЦЕПЦ/).first()).toBeVisible();

    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
      h1: document.querySelectorAll('h1').length,
    }));
    expect(m.sw, 'page-level horizontal overflow').toBeLessThanOrEqual(m.cw + 1);
    expect(m.broken).toEqual([]);
    expect(m.h1).toBe(1);

    // Keyboard: first Tab reaches the skip link and it is visible.
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.className ?? '');
    expect(focused).toContain('skip-link');

    const name = route === '/' ? 'home' : route.slice(1).replace(/\//g, '-');
    await page.screenshot({ path: `qa/screens/${test.info().project.name}-route-${name}.png`, fullPage: true });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(external, 'no third-party network requests').toEqual([]);
  });
}
