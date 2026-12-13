// Role tutorials (/tutorials, /tutorials/<slug>): static pages in both builds. Each renders its title,
// says plainly that registration is closed (no active register CTA), fits the viewport and has a
// step-by-step recording mode driven by ?step=N.
import { expect, test } from '@playwright/test';
import { TUTORIALS } from '../../src/features/tutorials/content';

const CLOSED = 'Бүртгэл одоогоор хаалттай';

async function checkPage(page: import('@playwright/test').Page, errors: string[]) {
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByRole('note', { name: CLOSED })).toBeVisible();
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    h1: document.querySelectorAll('h1').length,
  }));
  expect(m.sw, 'page-level horizontal overflow').toBeLessThanOrEqual(m.cw + 1);
  expect(m.h1).toBe(1);
  // Registration is closed: no link may invite people to register.
  await expect(page.locator('main').getByRole('link', { name: /Бүртгүүлэх|Бүртгэл үүсгэх/ })).toHaveCount(0);
  expect(errors, errors.join('\n')).toEqual([]);
}

function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('tutorials index lists every role guide', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/tutorials');
  await page.waitForLoadState('networkidle');
  for (const tu of TUTORIALS) {
    await expect(page.getByRole('link', { name: new RegExp(tu.title.mn) })).toBeVisible();
  }
  await checkPage(page, errors);
});

for (const tu of TUTORIALS) {
  test(`tutorial ${tu.slug}`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/tutorials/${tu.slug}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1, name: tu.title.mn })).toBeVisible();
    await expect(page.getByText('Зохиомол жишээ өгөгдөл — бодит хүн биш')).toBeVisible();
    await expect(page.locator('ol > li[id^="step-"]')).toHaveCount(tu.steps.length);
    if (tu.staff) await expect(page.getByText('хоёр алхамт баталгаажуулалт идэвхжүүлсэн дансанд').first()).toBeVisible();
    await checkPage(page, errors);
  });
}

test('step-by-step mode shows one step and moves with the buttons', async ({ page }) => {
  const tu = TUTORIALS[0];
  const errors = collectErrors(page);
  await page.goto(`/tutorials/${tu.slug}?step=2`);
  await expect(page.getByText(`Алхам 2 / ${tu.steps.length}`)).toBeVisible();
  await expect(page.locator('ol > li[id^="step-"]')).toHaveCount(1);
  await expect(page.locator('#step-2')).toBeFocused();
  await page.getByRole('button', { name: 'Дараах алхам' }).click();
  await expect(page).toHaveURL(/step=3/);
  await expect(page.getByText(`Алхам 3 / ${tu.steps.length}`)).toBeVisible();
  await page.getByRole('button', { name: 'Бүх алхам' }).click();
  await expect(page.locator('ol > li[id^="step-"]')).toHaveCount(tu.steps.length);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('unknown tutorial slug is not found', async ({ page }) => {
  const res = await page.goto('/tutorials/does-not-exist');
  expect(res?.status()).toBe(404);
});
