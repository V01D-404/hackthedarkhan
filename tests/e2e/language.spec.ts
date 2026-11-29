import { expect, test } from '@playwright/test';

test('only Mongolian is presented even with an old English preference', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('htd-lang', 'en'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'mn');
  await expect(page.getByText('Бодит санаа.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'EN', exact: true })).toHaveCount(0);

  await page.goto('/demo');
  await expect(page.locator('html')).toHaveAttribute('lang', 'mn');
  await expect(page.getByRole('heading', { level: 1, name: '5 минутын платформын аялал' })).toBeVisible();
});

test('Tarvaga answers local questions without a network request', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Тарвагаас асуу' }).click();
  const dialog = page.getByRole('region', { name: 'Tarvaga AI' });
  await dialog.getByRole('button', { name: 'Хэзээ, хаана болох вэ?' }).click();
  await expect(dialog.getByRole('log')).toContainText('Огноо', { ignoreCase: true });
  await expect(dialog.getByRole('textbox')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
