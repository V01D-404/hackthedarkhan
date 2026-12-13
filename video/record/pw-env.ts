// Imported BEFORE Playwright. Playwright's `recordVideo` needs its own ffmpeg build at
// $PLAYWRIGHT_BROWSERS_PATH/ffmpeg-<revision>/ffmpeg-linux. When the pinned revision is missing (an image with an
// older Playwright browser set), build a private browsers dir under video/out/.pw-browsers that links the existing
// entries plus an ffmpeg-<revision> pointing at an available ffmpeg (the system ffmpeg with libvpx, else an older
// Playwright build). Nothing outside video/out is changed. `npx playwright install ffmpeg` is the alternative.
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

function ffmpegRevision(): string | undefined {
  try {
    const file = path.join(path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json');
    const data = JSON.parse(readFileSync(file, 'utf8')) as { browsers: { name: string; revision: string }[] };
    return data.browsers.find((b) => b.name === 'ffmpeg')?.revision;
  } catch {
    return undefined;
  }
}

function prepare() {
  if (os.platform() !== 'linux') return;
  const rev = ffmpegRevision();
  const current = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!rev || existsSync(path.join(current, `ffmpeg-${rev}`, 'ffmpeg-linux'))) return;
  // Prefer a system ffmpeg with libvpx (accepts the options newer Playwright passes), else an older Playwright build.
  let ffmpeg: string | undefined;
  try {
    const sys = execFileSync('sh', ['-c', 'command -v ffmpeg'], { encoding: 'utf8' }).trim();
    if (sys && execFileSync(sys, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).includes('libvpx')) ffmpeg = sys;
  } catch {
    ffmpeg = undefined;
  }
  if (!ffmpeg && existsSync(current)) {
    const older = readdirSync(current).filter((d) => /^ffmpeg-\d+$/.test(d)).sort().reverse();
    ffmpeg = older.map((d) => path.join(current, d, 'ffmpeg-linux')).find((f) => existsSync(f));
  }
  if (!ffmpeg) return;
  const priv = path.resolve(__dirname, '..', 'out', '.pw-browsers');
  mkdirSync(path.join(priv, `ffmpeg-${rev}`), { recursive: true });
  const link = (from: string, to: string) => {
    if (!existsSync(to)) symlinkSync(from, to);
  };
  link(ffmpeg, path.join(priv, `ffmpeg-${rev}`, 'ffmpeg-linux'));
  for (const marker of ['INSTALLATION_COMPLETE', 'DEPENDENCIES_VALIDATED']) {
    const f = path.join(priv, `ffmpeg-${rev}`, marker);
    if (!existsSync(f)) writeFileSync(f, '');
  }
  if (existsSync(current)) for (const d of readdirSync(current)) link(path.join(current, d), path.join(priv, d));
  process.env.PLAYWRIGHT_BROWSERS_PATH = priv;
  console.log(`note: Playwright ffmpeg-${rev} missing; using ${ffmpeg} via ${path.relative(process.cwd(), priv)}`);
}

prepare();
