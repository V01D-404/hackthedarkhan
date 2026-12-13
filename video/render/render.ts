// Render a tutorial: recording + timeline + config + narration/audio → out/<tutorial>.mp4 (+ .srt/.vtt).
//   npm --prefix video run render -- --tutorial builder [--concurrency 4] [--browser <chrome-headless-shell>]
// Options: --timeline --video --config --narration --audio-dir --out --frames 0-299 (preview range) --scale 0.5
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { toSrt, toVtt } from '../lib/subtitles';
import type { RenderProps } from '../lib/types';
import { probeVideo } from './media';
import { OUT, prepare, VIDEO_ROOT } from './prepare';

/** chrome-headless-shell: REMOTION_BROWSER, else the Playwright-managed copy, else Remotion downloads its own. */
export function defaultHeadlessShell(): string | undefined {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const base = '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  for (const dir of readdirSync(base).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().reverse()) {
    for (const sub of ['chrome-headless-shell-linux64', 'chrome-linux']) {
      for (const exe of ['chrome-headless-shell', 'headless_shell']) {
        const file = path.join(base, dir, sub, exe);
        if (existsSync(file)) return file;
      }
    }
  }
  return undefined;
}

export interface RenderOptions {
  tutorial: string;
  timeline?: string;
  video?: string;
  config?: string;
  narration?: string;
  audioDir?: string;
  out?: string;
  browser?: string;
  concurrency?: number;
  frames?: [number, number];
  scale?: number;
  cards?: RenderProps['cards'];
}

export async function renderTutorial(o: RenderOptions) {
  const started = Date.now();
  const prepared = await prepare({ ...o, normalise: true });
  for (const w of prepared.warnings) console.warn('warn:', w);
  const props = prepared.props;
  const out = o.out ?? path.join(OUT, o.tutorial + '.mp4');
  writeFileSync(out.replace(/\.mp4$/, '.srt'), toSrt(props.cues));
  writeFileSync(out.replace(/\.mp4$/, '.vtt'), toVtt(props.cues));
  console.log(`plan: ${props.scenes.length} scenes, ${props.zooms.length} zooms, ${props.clicks.length} clicks, ${props.cues.length} cues, ${props.audio.length} audio tracks, ${(props.durationInFrames / props.fps).toFixed(1)} s, sync offset ${prepared.syncOffsetMs} ms`);
  const serveUrl = await bundle({ entryPoint: path.join(VIDEO_ROOT, 'remotion', 'index.ts'), publicDir: prepared.stage });
  const browserExecutable = o.browser ?? defaultHeadlessShell() ?? null;
  const inputProps = props as unknown as Record<string, unknown>;
  const composition = await selectComposition({ serveUrl, id: 'Tutorial', inputProps, browserExecutable, chromeMode: 'headless-shell' });
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: out,
    inputProps,
    browserExecutable,
    chromeMode: 'headless-shell',
    concurrency: o.concurrency ?? null,
    frameRange: o.frames ?? null,
    scale: o.scale ?? 1,
    crf: 20,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) {
        last = pct;
        console.log(`render ${o.tutorial}: ${pct}%`);
      }
    },
  });
  const meta = probeVideo(out);
  const result = { out, bytes: statSync(out).size, ...meta, seconds: (Date.now() - started) / 1000 };
  console.log(`wrote ${path.relative(process.cwd(), out)} · ${(result.bytes / 1024 / 1024).toFixed(2)} MB · ${meta.width}×${meta.height} · ${(meta.durationMs / 1000).toFixed(2)} s · ${meta.codec} · took ${result.seconds.toFixed(1)} s`);
  return { ...result, props, warnings: prepared.warnings };
}

async function main() {
  const { values } = parseArgs({
    options: {
      tutorial: { type: 'string' },
      timeline: { type: 'string' },
      video: { type: 'string' },
      config: { type: 'string' },
      narration: { type: 'string' },
      'audio-dir': { type: 'string' },
      out: { type: 'string' },
      browser: { type: 'string' },
      concurrency: { type: 'string' },
      frames: { type: 'string' },
      scale: { type: 'string' },
    },
  });
  if (!values.tutorial) throw new Error('usage: render --tutorial <builder|mentor|team|submit|organizer|judge|mcp>');
  const frames = values.frames?.split('-').map(Number) as [number, number] | undefined;
  await renderTutorial({
    tutorial: values.tutorial,
    timeline: values.timeline,
    video: values.video,
    config: values.config,
    narration: values.narration,
    audioDir: values['audio-dir'],
    out: values.out,
    browser: values.browser,
    concurrency: values.concurrency ? Number(values.concurrency) : undefined,
    frames,
    scale: values.scale ? Number(values.scale) : undefined,
  });
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
