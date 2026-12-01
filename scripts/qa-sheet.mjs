// Contact sheet of QA frames, for reviewing a whole scroll sequence at a glance.
// Usage: node scripts/qa-sheet.mjs <file-prefix> <out.png> [columns] [cell width]   (reads qa/screens/pages, or QA_DIR)
import { chromium } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.QA_DIR || 'qa/screens/pages';
const [prefix, out, cols = '3', w = '600'] = process.argv.slice(2);
const files = readdirSync(dir)
  .filter((f) => new RegExp(prefix).test(f) && !f.includes('sheet'))
  .sort();
const imgs = files.map((f) => `<img src="data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}" style="width:100%">`).join('');
const html = `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;padding:6px;align-items:start">${imgs}</body>`;
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: Number(cols) * (Number(w) + 6) + 6, height: 800 } });
await p.setContent(html, { waitUntil: 'load' });
await p.waitForTimeout(400);
await p.screenshot({ path: join(dir, out), fullPage: true });
await b.close();
