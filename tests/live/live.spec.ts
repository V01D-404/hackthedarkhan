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
  await expect(page).toHaveURL(/\/builder$/);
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

test('real journey: sign up → verify → register directly → ticket → create team', async ({ page }) => {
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
  await expect(page).toHaveURL(/\/builder$/);
  await expect(page.getByRole('heading', { level: 1, name: new RegExp('Сайн уу, ' + name) })).toBeVisible();

  // A used link explains itself instead of failing silently.
  await page.goto(`/verify?token=${token}`);
  await expect(page.getByRole('alert').filter({ hasText: 'аль хэдийн ашигласан' })).toBeVisible();
  await page.goto('/verify?token=this-link-was-never-issued-000000');
  await expect(page.getByRole('alert').filter({ hasText: 'Холбоос хүчингүй' })).toBeVisible();
  await page.goto('/apply');
  // Step 1 — you. Basic choices autosave to the server draft; contact fields never do.
  await page.getByRole('radio', { name: '18+', exact: true }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Ноорог хадгалагдсан' })).toBeVisible();
  await page.reload();
  await expect(page.locator('input[name=ageBand][value=Open]')).toBeChecked();
  await expect(page.getByLabel('Утас')).toHaveValue('');
  await page.getByLabel('Овог, нэр (бүтнээр)').fill('Synthetic UI Tester');
  await page.getByLabel('Утас').fill('+976 99000010');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  // Step 2 — study & location (conditional fields).
  await page.getByText('Бие даасан / бусад', { exact: true }).click();
  await page.getByLabel('Сургуулийн нэр').fill('Synthetic Studio');
  await page.getByLabel('Аймаг / хот').fill('Darkhan-Uul');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  // Step 3 — skills.
  await page.getByText('Бага зэрэг', { exact: true }).click();
  await page.getByText('Frontend', { exact: true }).click();
  await page.getByText('Дизайн', { exact: true }).click();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  // Step 4 — track & team.
  await page.getByText('Нээлттэй инноваци', { exact: true }).click();
  await page.getByText('Багийн гишүүн хайж байна', { exact: true }).click();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  // Step 5 — food & comfort: size is required, so continuing without it shows an error first.
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Футболкийн хэмжээгээ сонгоно уу' })).toBeVisible();
  await page.getByText('M', { exact: true }).click();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  // Step 6 — safety & consent.
  await page.getByLabel('Яаралтай үед холбогдох хүн').fill('Synthetic Contact');
  await page.getByLabel('Түүний утас').fill('+976 99000011');
  await page.getByLabel('Таны хэн болох').fill('sibling');
  await page.getByLabel(/дүрэм, аюулгүй ажиллагааны төслийг уншиж зөвшөөрсөн/).check();
  await page.getByLabel(/Нууцлалын мэдэгдлийг уншсан/).check();
  await page.getByLabel(/гадаадын дэд бүтцэд/).check();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await expect(page.getByText('Илгээхээс өмнө нягтлаарай')).toBeVisible();
  await page.getByRole('button', { name: 'Бүртгүүлэх' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Бүртгэл баталгаажсан' })).toBeVisible();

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
  await expect(page.getByText('Бодит санаа.', { exact: true })).toBeVisible();
  await expect(page.locator('canvas.signal-canvas')).toBeAttached();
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
  } else {
    await page.getByRole('navigation', { name: 'Үндсэн цэс' }).getByRole('link', { name: 'Чиглэлүүд' }).click();
    await expect(page).toHaveURL(/\/tracks$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/); // history still works with page transitions
  }

  // Reduced motion: no motion class, content visible immediately.
  const ctx = await browser.newContext({ reducedMotion: 'reduce', baseURL: test.info().project.use.baseURL });
  const calm = await ctx.newPage();
  await calm.goto('/');
  await expect(calm.locator('html')).not.toHaveClass(/motion/);
  await expect(calm.getByText('Бодит санаа.', { exact: true })).toBeVisible();
  await ctx.close();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('no horizontal overflow from 360px to 1920px on key pages', async ({ browser }) => {
  test.skip(test.info().project.name.endsWith('390'), 'viewport sweep runs once');
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage();
    for (const route of ['/', '/tracks', '/login', '/register']) {
      await p.goto(route, { waitUntil: 'domcontentloaded' });
      await p.evaluate(() => document.fonts.ready);
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw, `${route} @ ${width}px`).toBeLessThanOrEqual(m.cw + 1);
    }
    await ctx.close();
  }
});

test('auth uses the bundled intro video with play and pause controls', async ({ page }) => {
  await page.goto('/login');
  const media = await page.request.get('/media/htd-intro.mp4', { headers: { range: 'bytes=0-100' } });
  expect([200, 206]).toContain(media.status());
  expect(media.headers()['content-type']).toContain('video/mp4');
  const video = page.locator('video');
  await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.currentTime)).toBeGreaterThan(0);
  await expect(video).toHaveJSProperty('muted', true);
  await shot(page, 'auth-playing');
  await page.getByRole('button', { name: 'Түр зогсоох' }).click();
  await expect(video).toHaveJSProperty('paused', true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Тоглуулах', exact: true })).toBeVisible();
  await expect(video).toHaveJSProperty('paused', true);
  await page.getByRole('button', { name: 'Тоглуулах', exact: true }).click();
  await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.currentTime)).toBeGreaterThan(0);
});


test('live public pages use real platform labels and the legacy demo URL redirects', async ({ page }) => {
  const legacy = await page.request.get('/demo', { maxRedirects: 0 });
  expect(legacy.status()).toBe(307);
  expect(legacy.headers()['location']).toBe('/workspace');
  await page.goto('/projects');
  await expect(page).toHaveTitle(/Төслүүд/);
  await expect(page).not.toHaveTitle(/DEMO/i);
  await expect(page.getByRole('heading', { name: 'Экспо.' })).toBeVisible();
  await expect(page.getByText(/DEMO илгээлт|Төсөл илгээх demo|DEMO үр дүн/)).toHaveCount(0);
});


test('live public information does not show presentation-only copy or unpublished timetable', async ({ page }) => {
  await page.route('**/api/ops/public', async route => {
    await route.fulfill({ json: { data: { facts: { dateConfirmed: false, eventDate: '', venueConfirmed: false, venueName: '', capacity: 80 }, schedulePublished: false, schedule: [], sponsors: [], qa: [], tracks: [], results: [], stage: { announcements: [], message: '', countdownTo: null } } } });
  });
  await page.goto('/schedule');
  await expect(page.getByText('Хөтөлбөр хараахан нийтлэгдээгүй байна.')).toBeVisible();
  await expect(page.getByText('2027.03.13 · зохион байгуулагчийн сонгосон')).toBeVisible();
  await expect(page.getByText('Дархан-Уул · 31 дүгээр сургууль')).toBeVisible();
  await expect(page.getByText('07:00 → 22:00', { exact: true })).toHaveCount(0);
  await page.goto('/about');
  await expect(page.getByText(/Ажиллаж буй demo үзэх|Интерактив demo-г хэрэгжүүлэх/)).toHaveCount(0);
  await page.goto('/faq');
  await expect(page.getByText(/DEMO загвар бөгөөд/)).toHaveCount(0);
  await page.locator('summary').filter({ hasText: 'Хэдэн хүн оролцох вэ?' }).click();
  await expect(page.getByText(/Сурагчдад 100 суудал баталсан/)).toBeVisible();
  await expect(page.getByText(/50–80 builder/)).toHaveCount(0);
  await page.goto('/tracks');
  await expect(page.getByText(/Шүүгчийн demo самбар/)).toHaveCount(0);
});
