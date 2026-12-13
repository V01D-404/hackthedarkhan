// Remotion Studio settings. Preview a staged render (after `npm run render` staged out/stage/<tutorial>/):
//   npx remotion studio remotion/index.ts --public-dir out/stage/builder --props out/stage/builder/props.json
// Uses the preinstalled chrome-headless-shell (or REMOTION_BROWSER) instead of downloading a browser.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { Config } from '@remotion/cli/config';

function headlessShell(): string | undefined {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const base = '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  for (const dir of readdirSync(base).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().reverse()) {
    const file = path.join(base, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
    if (existsSync(file)) return file;
  }
  return undefined;
}

const browser = headlessShell();
if (browser) Config.setBrowserExecutable(browser);
Config.setChromeMode('headless-shell');
Config.setVideoImageFormat('jpeg');
