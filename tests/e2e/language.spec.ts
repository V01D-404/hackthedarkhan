// Language switch (MN ⇄ EN): persistence, html[lang], an English mini-flow, and no leftover
// Mongolian text on any route while English is selected.
import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/about', '/tracks', '/schedule', '/projects', '/faq', '/demo', '/apply', '/builder', '/builder/team', '/builder/submit', '/crew/check-in', '/crew/resources', '/judge', '/organizer'];
const CYRILLIC = /[Ѐ-ӿ]+/g;

async function useEnglish(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('htd-lang', 'en');
  });
}

test('switch persists across reloads and sets html[lang]', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText('Бодит санаа.').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'mn');

  await page.getByRole('group', { name: 'Хэл сонгох' }).first().getByRole('button', { name: 'EN' }).click();
  await expect(page.getByText('Real ideas.').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('group', { name: 'Choose language' }).first().getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(page.getByText('Real ideas.').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).not.toHaveClass(/lang-wait/);

  // Client navigation into the platform keeps the language; the platform strip has its own switch.
  await page.goto('/demo');
  await expect(page.getByRole('heading', { level: 1, name: 'The 5-minute platform tour' })).toBeVisible();
  await page.getByRole('group', { name: 'Choose language' }).first().getByRole('button', { name: 'MN' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '5 минутын платформын аялал' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'mn');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('English mini-flow: apply → QR check-in → duplicate, with English feedback', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/apply');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Please fix' })).toBeVisible();
  await page.getByRole('button', { name: 'Fill with example' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('I have read the example participant rules and safety guidance').check();
  await page.getByLabel('Example guardian consent').check();
  await page.getByRole('button', { name: 'Send DEMO application' }).click();
  await expect(page.getByText('Application accepted (DEMO). Your QR ticket is ready.')).toBeVisible();
  await expect(page.locator('svg[aria-label^="QR code"]').first()).toBeVisible();

  await page.goto('/crew/check-in');
  await page.getByRole('button', { name: 'Scan QR (simulation)' }).click();
  await expect(page.getByText('Admitted', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Scan QR (simulation)' }).click();
  await expect(page.getByText('Duplicate entry', { exact: true })).toBeVisible();
  await page.screenshot({ path: `qa/screens/${test.info().project.name}-en-checkin.png`, fullPage: false });
});

for (const route of ROUTES) {
  test(`EN has no leftover Mongolian: ${route}`, async ({ page }) => {
    await useEnglish(page);
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('main')).toBeVisible();
    // Open every accordion so hidden answers are checked too.
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
    const text = await page.evaluate(() => {
      const attrs = [...document.querySelectorAll('[aria-label],[alt],[placeholder]')]
        .map((el) => [el.getAttribute('aria-label'), el.getAttribute('alt'), el.getAttribute('placeholder')].filter(Boolean).join(' '))
        .join(' ');
      return `${document.body.innerText} ${attrs}`;
    });
    const found = [...new Set(text.match(CYRILLIC) ?? [])];
    expect(found, `Mongolian text left on ${route}`).toEqual([]);
    if (route === '/' || route === '/organizer') {
      const name = route === '/' ? 'home' : 'organizer';
      await page.screenshot({ path: `qa/screens/${test.info().project.name}-en-${name}.png`, fullPage: false });
    }
  });
}
