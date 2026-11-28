// Live-mode browser journeys against the real backend (in-memory PostgreSQL), plus motion/navigation checks.
import { expect, test, type Page } from '@playwright/test';
import { TEST_ENV } from '../../playwright.config';
import { ADMIN, appByName, FIX, lastMailLink, signIn } from '../api/helpers';

const shot = (page: Page, name: string) => page.screenshot({ path: `qa/screens/${test.info().project.name}-${name}.png`, fullPage: false });

async function uiLogin(page: Page, email: string, password = TEST_ENV.FIXTURE_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Имэйл').fill(email);
  await page.getByLabel('Нууц үг').fill(password);
  await page.getByRole('button', { name: 'Нэвтрэх' }).click();
  await expect(page).toHaveURL(/\/demo$/);
}

test('protected routes: anonymous visitors are sent to sign-in; wrong password is refused', async ({ page }) => {
  await page.goto('/organizer');
  await expect(page).toHaveURL(/\/login\?next=%2Forganizer$/);
  await page.getByLabel('Имэйл').fill(FIX('builder-n'));
  await page.getByLabel('Нууц үг').fill('definitely-wrong-password');
  await page.getByRole('button', { name: 'Нэвтрэх' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Имэйл эсвэл нууц үг буруу' })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('a builder sees their own workspace only; organizer area is refused in the UI and on the server', async ({ page }) => {
  await uiLogin(page, FIX('builder-n'));
  await expect(page.getByRole('heading', { level: 1, name: /Сайн уу, Builder N/ })).toBeVisible();
  await expect(page.getByRole('article', { name: /тасалбар/ })).toBeVisible(); // real ticket from the database
  await expect(page.locator('a[href="/organizer"]')).toHaveCount(0);
  await page.goto('/organizer');
  await expect(page.getByText('Энэ хэсэгт нэвтрэх эрхгүй')).toBeVisible();
  const res = await page.request.post('/api/actions', { data: { type: 'setLifecycle', payload: { to: 'REGISTRATION_OPEN' } } });
  expect(res.status()).toBe(403);
  await shot(page, 'live-builder-no-access');
});

test('real journey: sign up → verify → apply → organizer accepts → ticket → create team', async ({ page }) => {
  const project = test.info().project.name;
  const email = `ui.tester.${project.replace(/\W/g, '')}@example.org`;
  const password = 'ui-tester-long-password';
  const name = `UI Tester ${project.endsWith('390') ? 'M' : 'D'}`;

  await page.goto('/register');
  await expect(page.getByText(/урилгын код|access code/i)).toHaveCount(0); // the access-code gate is gone
  await page.getByLabel('Нэр', { exact: true }).fill(name);
  await page.getByLabel('Имэйл').fill(email);
  await page.getByLabel('Нууц үг').fill(password);
  await page.getByRole('button', { name: 'Бүртгэл үүсгэх' }).click();
  const inbox = page.getByRole('status').filter({ hasText: 'Имэйлээ шалгана уу' });
  await expect(inbox).toBeVisible();
  await expect(inbox).toContainText(email);
  await expect(page.getByRole('button', { name: /Дахин илгээх · \d+ сек/ })).toBeDisabled(); // 60-second cooldown
  await shot(page, 'live-check-inbox');

  const token = await lastMailLink(email);
  // The emailed link verifies on arrival, signs the person in and moves on to the dashboard.
  await page.goto(`/verify?token=${token}`);
  await expect(page.getByRole('status').filter({ hasText: 'Имэйл баталгаажлаа' })).toBeVisible();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`Сайн уу, ${name}`) })).toBeVisible();

  // A used link explains itself instead of failing silently.
  await page.goto(`/verify?token=${token}`);
  await expect(page.getByRole('alert').filter({ hasText: 'аль хэдийн ашигласан' })).toBeVisible();
  await page.goto('/verify?token=this-link-was-never-issued-000000');
  await expect(page.getByRole('alert').filter({ hasText: 'Холбоос хүчингүй' })).toBeVisible();
  await page.goto('/apply');
  await page.getByText('Open', { exact: true }).click();
  await page.getByText('Бие даасан', { exact: true }).click();
  await page.getByText('Бага зэрэг', { exact: true }).click();
  await page.getByText('Frontend', { exact: true }).click();
  await page.getByText('Дизайн', { exact: true }).click();
  await page.getByText('Open Innovation', { exact: true }).click();
  await page.getByText('Баг хайж байна', { exact: true }).click();
  await page.getByLabel(/дүрэм, аюулгүй ажиллагааны төслийг уншиж зөвшөөрсөн/).check();
  await page.getByRole('button', { name: 'Өргөдөл илгээх' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'хянагдаж байна' })).toBeVisible();
  await shot(page, 'live-application-review');

  // An organizer reviews it (through the real API, as a different signed-in user).
  const org = await signIn(FIX('organizer'));
  const applicant = appByName((await org.state()).state, name);
  expect(applicant.status).toBe('review');
  expect((await org.act('reviewApplication', { applicantId: applicant.id, decision: 'accepted' })).status).toBe(200);

  await page.reload();
  await expect(page.getByRole('article', { name: /тасалбар/ })).toBeVisible();
  await expect(page.getByText(/^HTD-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)).toBeVisible();

  await page.goto('/builder/team');
  await page.getByLabel('Багийн нэр').fill(`Баг ${name}`);
  await page.getByRole('button', { name: 'Баг үүсгэх' }).click();
  await expect(page.getByText(`“Баг ${name}” баг үүслээ`)).toBeVisible();
  await page.reload(); // persisted on the server, not in the browser
  await expect(page.getByRole('heading', { name: `Баг ${name}` })).toBeVisible();
  await shot(page, 'live-team');
});

test('crew check-in desk: real ticket accepted once, duplicate rejected', async ({ page }) => {
  const target = test.info().project.name.endsWith('390') ? 'Builder H' : 'Builder I';
  const org = await signIn(FIX('organizer'));
  const ticket = appByName((await org.state()).state, target).ticketToken as string;
  await uiLogin(page, FIX('crew'));
  await page.goto('/crew/check-in');
  await page.getByLabel('Токен гараар оруулах').fill(ticket);
  await page.getByRole('button', { name: 'Check-in шалгах' }).click();
  await expect(page.getByText('Зөвшөөрсөн', { exact: true })).toBeVisible();
  await page.getByLabel('Токен гараар оруулах').fill(ticket);
  await page.getByRole('button', { name: 'Check-in шалгах' }).click();
  await expect(page.getByText('Давхар оролт', { exact: true })).toBeVisible();
  await shot(page, 'live-checkin');
});

test('organizer control centre: lifecycle is admin-only, review queue and roles render from the database', async ({ page }) => {
  await uiLogin(page, FIX('organizer'));
  await page.goto('/organizer');
  await expect(page.getByRole('heading', { name: 'Эвентийн үе шат' })).toBeVisible();
  await expect(page.getByText('Үе шатыг зөвхөн администратор солино.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Хэрэглэгч ба эрх' })).toBeVisible();
  await expect(page.getByText(ADMIN.email)).toBeVisible();
  await shot(page, 'live-organizer');
});

test('motion + navigation: hero settles, menu is keyboard-operable, reduced motion is respected', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/motion/);
  const h1 = page.getByRole('heading', { level: 1, name: 'Hack the Darkhan' });
  await expect(h1).toBeVisible();
  // The headline finishes assembling: every letter ends at its resting transform.
  await expect.poll(async () => h1.locator('.conv-c').first().evaluate((el) => getComputedStyle(el).transform), { timeout: 5000 }).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  // The WebGL sculpture started (or the still mark is shown instead) — the stage is never empty.
  await expect.poll(async () => page.evaluate(() => document.documentElement.classList.contains('signal-on') || document.documentElement.classList.contains('signal-off')), { timeout: 8000 }).toBe(true);
  await expect(page.getByText('Бодит санаа.').first()).toBeVisible();
  await shot(page, 'live-home-hero');

  const mobile = test.info().project.name.endsWith('390');
  // Full-screen menu (all widths): opens, traps focus, Esc closes and returns focus, links navigate.
  {
    await page.getByRole('button', { name: 'Цэс нээх' }).click();
    const sheet = page.locator('#site-menu');
    await expect(sheet).toHaveAttribute('data-open', '');
    await expect(sheet.getByRole('link', { name: /Чиглэлүүд/ })).toBeVisible();
    await page.waitForTimeout(800);
    await shot(page, mobile ? 'live-mobile-menu' : 'live-menu');
    await page.keyboard.press('Escape');
    await expect(sheet).not.toHaveAttribute('data-open', '');
    await expect(page.getByRole('button', { name: 'Цэс нээх' })).toBeFocused();
  }
  if (mobile) {
    const sheet = page.locator('#site-menu');
    await page.getByRole('button', { name: 'Цэс нээх' }).click();
    await sheet.getByRole('link', { name: /Чиглэлүүд/ }).click();
    await expect(page).toHaveURL(/\/tracks$/);
    await expect(sheet).not.toHaveAttribute('data-open', ''); // closes on navigation
    await expect(page.locator('.burst:not(.burst-menu)')).toHaveAttribute('data-phase', 'idle', { timeout: 4000 }); // transition resolves
  } else {
    await page.getByRole('navigation', { name: 'Үндсэн цэс' }).getByRole('link', { name: 'Чиглэлүүд' }).click();
    await expect(page).toHaveURL(/\/tracks$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.burst:not(.burst-menu)')).toHaveAttribute('data-phase', 'idle', { timeout: 4000 }); // transition resolves
    await page.goBack();
    await expect(page).toHaveURL(/\/$/); // history still works with page transitions
  }

  // Reduced motion: no motion class, content visible immediately.
  const ctx = await browser.newContext({ reducedMotion: 'reduce', baseURL: test.info().project.use.baseURL });
  const calm = await ctx.newPage();
  await calm.goto('/');
  await expect(calm.locator('html')).not.toHaveClass(/motion/);
  await expect(calm.getByText('Бодит санаа.').first()).toBeVisible();
  expect(await calm.locator('.reveal').first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await ctx.close();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('no horizontal overflow from 360px to 1920px on key pages', async ({ browser }) => {
  test.skip(test.info().project.name.endsWith('390'), 'viewport sweep runs once');
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage();
    for (const route of ['/', '/tracks', '/login', '/register']) {
      await p.goto(route);
      await p.waitForLoadState('networkidle');
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw, `${route} @ ${width}px`).toBeLessThanOrEqual(m.cw + 1);
    }
    await ctx.close();
  }
});
