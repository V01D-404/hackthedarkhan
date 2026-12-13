// Subtitles (SRT + WebVTT) for a tutorial, without rendering the video.
//   npm --prefix video run subtitles -- --tutorial builder [--narration-only] [--out out/builder]
// With a recording timeline (out/raw/<t>.timeline.json) the cues use exactly the render's timing plan (audio
// durations from out/audio/<t>/ when present, else estimated reading time). With --narration-only, or when no
// recording exists yet, scenes are laid end to end: intro card, each scene (lead + speech + tail), outro card.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseConfig } from '../lib/config';
import { narrationMs, normaliseCues, sceneCues, toSrt, toVtt } from '../lib/subtitles';
import type { Cue, NarrationFile, TutorialConfig } from '../lib/types';

const VIDEO_ROOT = path.resolve(__dirname, '..');
const OUT = path.join(VIDEO_ROOT, 'out');

/** Cues for narration alone: intro, scenes in config order, outro; each part lasts lead + speech + tail. */
export function narrationOnlyCues(config: TutorialConfig, narration: NarrationFile, audioMs: Record<string, number> = {}): Cue[] {
  const n = config.narration;
  const s = config.subtitles;
  const ids = ['intro', ...config.scenes.map((x) => x.id), 'outro'];
  const cues: Cue[] = [];
  let t = 0;
  for (const id of ids) {
    const lines = narration.scenes[id] ?? [];
    const speech = narrationMs(lines, audioMs[id], n.charsPerSecond, s.maxLineChars, s.maxLines);
    const start = t + n.leadMs;
    cues.push(
      ...sceneCues({ lines, start, audioMs: audioMs[id], charsPerSecond: n.charsPerSecond, maxLineChars: s.maxLineChars, maxLines: s.maxLines }),
    );
    const min = id === 'intro' ? config.intro.minMs : id === 'outro' ? config.outro.minMs : (config.scenes.find((x) => x.id === id)?.minMs ?? 0);
    t += Math.max(min, n.leadMs + speech + n.tailMs);
  }
  return normaliseCues(cues);
}

function audioDurations(dir: string): Record<string, number> {
  const file = path.join(dir, 'durations.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>) : {};
}

async function main() {
  const { values } = parseArgs({
    options: {
      tutorial: { type: 'string' },
      'narration-only': { type: 'boolean', default: false },
      out: { type: 'string' },
    },
  });
  const t = values.tutorial;
  if (!t) throw new Error('usage: subtitles --tutorial <slug> [--narration-only] [--out <path without extension>]');
  const base = values.out ?? path.join(OUT, t);
  mkdirSync(path.dirname(base), { recursive: true });
  const timeline = path.join(OUT, 'raw', t + '.timeline.json');
  let cues: Cue[];
  let how: string;
  if (!values['narration-only'] && existsSync(timeline)) {
    // Same plan as the render (uses out/stage/<t>/sync.json from an earlier render when present).
    const { prepare } = await import('../render/prepare');
    cues = (await prepare({ tutorial: t, normalise: false })).props.cues;
    how = 'recording timeline';
  } else {
    const config = parseConfig(JSON.parse(readFileSync(path.join(VIDEO_ROOT, 'config', t + '.json'), 'utf8')), t + '.json');
    const narration = JSON.parse(readFileSync(path.join(VIDEO_ROOT, 'narration', t + '.mn.json'), 'utf8')) as NarrationFile;
    const audioDir = path.join(OUT, 'audio', t);
    const audio = audioDurations(audioDir);
    cues = narrationOnlyCues(config, narration, audio);
    const measured = existsSync(audioDir) ? readdirSync(audioDir).filter((f) => f.endsWith('.mp3')).length : 0;
    how = `narration only (${measured ? measured + ' measured audio files' : 'estimated reading time'})`;
  }
  writeFileSync(base + '.srt', toSrt(cues));
  writeFileSync(base + '.vtt', toVtt(cues));
  const end = cues.length ? cues[cues.length - 1].end : 0;
  console.log(`${t}: ${cues.length} cues, ${(end / 1000).toFixed(1)} s, from ${how} → ${path.relative(process.cwd(), base)}.srt/.vtt`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
