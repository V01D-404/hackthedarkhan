// Renders the transactional emails to PNG for design review (desktop and phone widths).
// Usage: npx tsx scripts/qa-email.ts   → qa/screens/email/*.png
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { resetMail, verificationMail } from '../src/server/email-templates';

const OUT = 'qa/screens/email';
mkdirSync(OUT, { recursive: true });
const logo = `data:image/png;base64,${readFileSync('public/brand/email_mark.png').toString('base64')}`;
const url = 'https://example.org/verify?token=EXAMPLE-TOKEN-NOT-REAL-0123456789abcdef';
const mails = {
  'verify-mn': verificationMail('builder@example.org', url, 'mn'),
  'verify-en': verificationMail('builder@example.org', url, 'en'),
  'reset-en': resetMail('builder@example.org', url.replace('verify', 'reset'), 'en'),
};

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' });
  for (const [name, mail] of Object.entries(mails)) {
    const html = (mail.html ?? '').replace('cid:htd-mark', logo);
    writeFileSync(`${OUT}/${name}.html`, html);
    for (const width of [640, 375]) {
      const page = await browser.newPage({ viewport: { width, height: 700 } });
      await page.setContent(html, { waitUntil: 'load' });
      await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: true });
      await page.close();
    }
  }
  await browser.close();
  console.log('rendered', Object.keys(mails).join(', '));
}
void main();
