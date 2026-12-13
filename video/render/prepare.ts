// Gather everything a render needs into out/stage/<tutorial>/ (Remotion's public dir) and build the plan.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseConfig } from '../lib/config';
import { buildPlan, type PlanResult } from '../lib/plan';
import { assertTimeline, clipToVideo, shiftTimeline } from '../lib/timeline';
import type { FontFace, NarrationFile, RenderProps, SceneAudio, Timeline } from '../lib/types';
import { theme } from '../remotion/theme';
import { extractStill, findSyncFrameMs, normaliseRecording, probeDurationMs, probeVideo } from './media';

export const VIDEO_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(VIDEO_ROOT, '..');
export const OUT = path.join(VIDEO_ROOT, 'out');

const RANGES: Record<string, string> = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  'cyrillic-ext': 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F',
};

export interface PrepareOptions {
  tutorial: string;
  timeline?: string;
  video?: string;
  config?: string;
  narration?: string;
  /** Folder with <scene>.mp3 files (default out/audio/<tutorial>). */
  audioDir?: string;
  /** Re-encode the recording and detect the sync frame (render). Subtitle-only runs skip it. */
  normalise?: boolean;
  cards?: RenderProps['cards'];
}

export interface Prepared extends PlanResult {
  stage: string;
  timeline: Timeline;
  syncOffsetMs: number;
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as unknown;

/** Title-card text from the tutorial content module (falls back to the config tutorial id). */
export async function cardsFor(tutorial: string): Promise<RenderProps['cards']> {
  try {
    const content = await import('../../src/features/tutorials/content');
    const t = content.tutorialBySlug(tutorial as never);
    if (t) {
      const notes = [content.EXAMPLE_LABEL.mn, content.CLOSED_NOTICE.title.mn];
      if (t.staff) notes.push('Зөвхөн зөвшөөрөгдсөн ажилтны данс');
      return {
        intro: { index: t.index, title: t.title.mn, subtitle: t.short.mn, notes },
        outro: { title: 'Дэлгэрэнгүй заавар', subtitle: '/tutorials/' + t.slug, notes: [content.EXAMPLE_LABEL.mn] },
      };
    }
  } catch (e) {
    console.warn('warn: tutorial content not loaded:', e instanceof Error ? e.message : e);
  }
  return {
    intro: { index: '', title: tutorial, subtitle: '', notes: [] },
    outro: { title: 'HACK THE DARKHAN', subtitle: '/tutorials', notes: [] },
  };
}

function stageFonts(stage: string): FontFace[] {
  const dir = path.join(stage, 'fonts');
  mkdirSync(dir, { recursive: true });
  const faces: FontFace[] = [];
  for (const f of theme.fontFiles) {
    for (const [subset, file] of Object.entries(f.subsets)) {
      const from = path.join(REPO_ROOT, 'node_modules', f.pkg, file);
      if (!existsSync(from)) {
        console.warn('warn: font file missing, system font used instead:', path.relative(REPO_ROOT, from));
        continue;
      }
      copyFileSync(from, path.join(dir, file));
      faces.push({ family: f.family, src: 'fonts/' + file, weight: f.weight, unicodeRange: RANGES[subset] });
    }
  }
  return faces;
}

/** Copy <scene>.mp3 (or .wav/.m4a) files into the stage and measure them. */
export function stageAudio(audioDir: string, stage: string): Record<string, SceneAudio> {
  const audio: Record<string, SceneAudio> = {};
  if (!existsSync(audioDir)) return audio;
  mkdirSync(path.join(stage, 'audio'), { recursive: true });
  for (const file of readdirSync(audioDir)) {
    const m = /^(.+)\.(mp3|wav|m4a)$/.exec(file);
    if (!m) continue;
    copyFileSync(path.join(audioDir, file), path.join(stage, 'audio', file));
    audio[m[1]] = { src: 'audio/' + file, durationMs: probeDurationMs(path.join(audioDir, file)) };
  }
  return audio;
}

export async function prepare(o: PrepareOptions): Promise<Prepared> {
  const t = o.tutorial;
  const timelineFile = o.timeline ?? path.join(OUT, 'raw', t + '.timeline.json');
  const videoFile = o.video ?? path.join(OUT, 'raw', t + '.webm');
  const configFile = o.config ?? path.join(VIDEO_ROOT, 'config', t + '.json');
  const narrationFile = o.narration ?? path.join(VIDEO_ROOT, 'narration', t + '.mn.json');
  const audioDir = o.audioDir ?? path.join(OUT, 'audio', t);
  for (const f of [timelineFile, configFile]) if (!existsSync(f)) throw new Error('missing ' + path.relative(process.cwd(), f));
  const config = parseConfig(readJson(configFile), path.basename(configFile));
  const narration = existsSync(narrationFile) ? (readJson(narrationFile) as NarrationFile) : undefined;
  let timeline = assertTimeline(readJson(timelineFile), timelineFile) as Timeline & { sync?: { t: number } };
  const stage = path.join(OUT, 'stage', t);
  mkdirSync(stage, { recursive: true });
  const syncFile = path.join(stage, 'sync.json');
  let syncOffsetMs = 0;
  if (o.normalise) {
    if (!existsSync(videoFile)) throw new Error('missing ' + path.relative(process.cwd(), videoFile));
    const screen = path.join(stage, 'screen.mp4');
    normaliseRecording(videoFile, screen, config.fps);
    const meta = probeVideo(screen);
    const frame = findSyncFrameMs(screen, config.fps);
    if (frame === null || timeline.sync === undefined) console.warn('warn: sync frame not found; assuming the video starts with the recorder clock');
    else syncOffsetMs = frame - timeline.sync.t;
    writeFileSync(syncFile, JSON.stringify({ syncOffsetMs, videoMs: meta.durationMs }) + '\n');
    timeline = clipToVideo(shiftTimeline(timeline, syncOffsetMs), meta.durationMs);
  } else if (existsSync(syncFile)) {
    const s = readJson(syncFile) as { syncOffsetMs: number; videoMs: number };
    syncOffsetMs = s.syncOffsetMs;
    timeline = clipToVideo(shiftTimeline(timeline, syncOffsetMs), s.videoMs);
  }
  const audio = stageAudio(audioDir, stage);
  const fonts = stageFonts(stage);
  const plan = buildPlan({ timeline, config, narration, audio, videoSrc: 'screen.mp4', cards: o.cards ?? (await cardsFor(t)), fonts });
  if (o.normalise) {
    // Freeze frames as exact stills (seeking a paused video inside a Sequence is not frame-exact).
    mkdirSync(path.join(stage, 'holds'), { recursive: true });
    plan.props.segments.forEach((seg, i) => {
      if (seg.kind !== 'hold') return;
      const file = `holds/hold-${i}.png`;
      extractStill(path.join(stage, 'screen.mp4'), seg.srcAt, path.join(stage, file));
      seg.image = file;
    });
  }
  writeFileSync(path.join(stage, 'props.json'), JSON.stringify(plan.props, null, 1) + '\n');
  return { ...plan, stage, timeline, syncOffsetMs };
}
