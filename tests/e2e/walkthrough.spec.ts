// The 5-minute meeting walkthrough (DEMO_SCENARIO.md), driven through the real UI.
import { expect, test, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const shot = (page: Page, name: string) => page.screenshot({ path: `qa/screens/${test.info().project.name}-${name}.png`, fullPage: false });

async function freshStart(page: Page) {
  await page.goto('/demo');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('5-minute tour: apply → team → QR → submit → judge → organizer', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const mobile = test.info().project.name.includes('mobile');

  await freshStart(page);
  await page.getByRole('button', { name: 'Аялал эхлүүлэх' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: /Hack the/i })).toBeVisible();
  await shot(page, '01-home');

  // 2 — application
  await page.getByRole('region', { name: 'Demo аялал' }).getByRole('button', { name: /Бүртгэлийн загвар/ }).last().click();
  await expect(page).toHaveURL(/\/apply$/);
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'зүйлийг засна уу' })).toBeVisible();
  await page.getByRole('button', { name: 'Жишээгээр бөглөх' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByLabel('Оролцогчийн дүрэм, аюулгүй ажиллагааны жишээг уншсан').check();
  await page.getByLabel('Асран хамгаалагчийн зөвшөөрлийн жишээ').check();
  await shot(page, '02-apply-review');
  await page.getByRole('button', { name: 'DEMO өргөдөл илгээх' }).click();
  const qr = page.locator('svg[aria-label^="QR код"]').first();
  await expect(qr).toBeVisible();

  // The QR is real: decode the rendered pixels and compare with the opaque token.
  // Centre it first: the fixed tour bar and the toast sit over the bottom edge of a phone screen.
  await qr.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const png = PNG.sync.read(await qr.screenshot());
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  expect(decoded?.data).toBe('HTD-DEMO-A7F2');
  await shot(page, '03-ticket');

  // 3 — team
  await page.goto('/builder/team');
  await page.getByRole('button', { name: 'Баг үүсгэх' }).click();
  const browse = page.locator('#browse');
  for (const n of ['Builder B', 'Builder C', 'Builder D']) await browse.locator('li', { hasText: n }).getByRole('button', { name: /Урих/ }).click();
  // aria-disabled controls stay clickable on purpose and explain the rejection
  await browse.locator('li', { hasText: 'Builder F' }).getByRole('button', { name: /Урих/ }).dispatchEvent('click');
  await expect(page.getByRole('alert').filter({ hasText: 'дээд хязгаарт' })).toBeVisible();
  const roster = page.locator('#roster');
  await roster.locator('li', { hasText: 'Builder B' }).getByRole('button', { name: 'Зөвшөөрсөн' }).click();
  await roster.locator('li', { hasText: 'Builder C' }).getByRole('button', { name: 'Татгалзсан' }).click();
  await roster.locator('li', { hasText: 'Builder D' }).getByRole('button', { name: 'Зөвшөөрсөн' }).click();
  await page.locator('#band-filter').selectOption('all');
  await browse.locator('li', { hasText: 'Builder E' }).getByRole('button', { name: /Урих/ }).dispatchEvent('click');
  await expect(page.getByRole('alert').filter({ hasText: 'насны бүлэг таарахгүй' })).toBeVisible();
  await expect(roster.getByText('3/4 суудал')).toBeVisible();
  await shot(page, '04-team');

  // 4 — check-in
  await page.goto('/crew/check-in');
  await page.getByLabel('Токен гараар оруулах').fill('htd-demo-a7f2');
  await page.getByRole('button', { name: 'Check-in шалгах' }).click();
  await expect(page.getByText('Зөвшөөрсөн', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'QR уншуулах (симуляц)' }).click();
  await expect(page.getByText('Давхар оролт', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Merch олгох' }).click();
  await shot(page, '05-checkin');

  // 5 — submit (non-software, no repo) + deadline lock
  await page.goto('/builder/submit');
  await page.getByRole('switch').check();
  await expect(page.getByRole('button', { name: 'DEMO илгээх' })).toBeDisabled();
  await page.getByRole('switch').uncheck();
  await page.getByRole('button', { name: 'Жишээ: биет' }).click();
  await page.getByRole('button', { name: 'DEMO илгээх' }).click();
  await expect(page.getByText(/Илгээсэн \d\d:\d\d/).first()).toBeVisible();
  await shot(page, '06-submitted');

  // 6 — judge
  await page.goto('/judge');
  await page.locator('#c-prototype').fill('35');
  await expect(page.getByText('0–30 хооронд бүхэл тоо')).toBeVisible();
  const vals: [string, string][] = [
    ['prototype', '26'],
    ['innovation', '20'],
    ['value', '17'],
    ['feasibility', '12'],
    ['demo', '8'],
  ];
  for (const [id, v] of vals) await page.locator(`#c-${id}`).fill(v);
  await expect(page.locator('#rubric [aria-live=polite]')).toContainText('83');
  await page.locator('#note').fill('Туршилтын хэмжилт тодорхой, аюулгүй загвар.');
  await page.getByLabel(/биечлэн үзэж шалгасан/).check();
  await page.getByRole('button', { name: 'Оноо түгжих' }).click();
  await page.getByRole('button', { name: '83/100 түгжих' }).click();
  await expect(page.locator('#rubric').getByText(/Түгжсэн \d\d:\d\d/)).toBeVisible();
  await expect(page.locator('#c-prototype')).toBeDisabled();
  await shot(page, '07-judge');

  // 7 — organizer: counts reflect the session
  await page.goto('/organizer');
  await expect(page.getByText('Бодит бүртгэл', { exact: true })).toBeVisible();
  await expect(page.locator('main')).toContainText('26');
  await expect(page.locator('#gates')).toContainText('PENDING');
  await shot(page, '08-organizer');

  // Refresh keeps the session; reset restores the seed.
  await page.reload();
  await expect(page.locator('#participants')).toContainText('Builder A');
  await page.getByRole('button', { name: 'Demo сэргээх' }).click();
  await page.getByRole('button', { name: 'Тийм, сэргээх' }).click();
  await expect(page.locator('#participants')).not.toContainText('Builder A');

  expect(errors, errors.join('\n')).toEqual([]);
  void mobile;
});
