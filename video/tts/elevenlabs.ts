// Mongolian narration → one ElevenLabs text-to-speech mp3 per scene, plus measured durations.
//
//   npm --prefix video run narrate -- --tutorial builder                       # dry run: prints what it would send
//   ELEVENLABS_API_KEY=… npm --prefix video run narrate -- --tutorial builder --voice <voice_id> [--model eleven_v3]
//
// It only calls the paid API when BOTH the ELEVENLABS_API_KEY environment variable and --voice are given.
// Output: out/audio/<tutorial>/<scene>.mp3, durations.json (ms per scene) and manifest.json (text hash per scene, so
// unchanged scenes are not synthesised again; --force redoes them). The render picks the mp3 files up by scene id.
// The key is read from the environment only and is never printed or written anywhere.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { estimateSpeechMs, lineSay } from '../lib/subtitles';
import type { NarrationFile } from '../lib/types';
import { probeDurationMs } from '../render/media';

const VIDEO_ROOT = path.resolve(__dirname, '..');
const API = 'https://api.elevenlabs.io/v1/text-to-speech/';

export interface SceneRequest {
  scene: string;
  /** Text sent to the engine (the `say` respellings joined with spaces). */
  text: string;
  file: string;
  hash: string;
}

/** One request per scene, in narration order (intro first, outro last). */
export function sceneRequests(n: NarrationFile, outDir: string, voice: string, model: string): SceneRequest[] {
  const ids = Object.keys(n.scenes);
  const ordered = ['intro', ...ids.filter((x) => x !== 'intro' && x !== 'outro'), 'outro'].filter((x) => n.scenes[x]?.length);
  return ordered.map((scene) => {
    const text = n.scenes[scene].map(lineSay).join(' ').replace(/\s+/g, ' ').trim();
    const hash = createHash('sha256').update([voice, model, text].join('\n')).digest('hex').slice(0, 16);
    return { scene, text, file: path.join(outDir, scene + '.mp3'), hash };
  });
}

async function synthesise(r: SceneRequest, o: { key: string; voice: string; model: string; format: string; language?: string; stability?: number }) {
  const body: Record<string, unknown> = { text: r.text, model_id: o.model };
  if (o.language) body.language_code = o.language;
  if (o.stability !== undefined) body.voice_settings = { stability: o.stability, similarity_boost: 0.75 };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}${encodeURIComponent(o.voice)}?output_format=${encodeURIComponent(o.format)}`, {
      method: 'POST',
      headers: { 'xi-api-key': o.key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify(body),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const detail = (await res.text()).slice(0, 400);
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      console.warn(`  ${r.scene}: HTTP ${res.status}, retrying in ${attempt * 5} s`);
      await new Promise((ok) => setTimeout(ok, attempt * 5000));
      continue;
    }
    throw new Error(`${r.scene}: ElevenLabs HTTP ${res.status}: ${detail}`);
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      tutorial: { type: 'string' },
      voice: { type: 'string' },
      model: { type: 'string' },
      format: { type: 'string' },
      language: { type: 'string' },
      stability: { type: 'string' },
      scene: { type: 'string' },
      narration: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean', default: false },
    },
  });
  const t = values.tutorial;
  if (!t) throw new Error('usage: narrate --tutorial <slug> [--voice <voice_id>] [--model eleven_v3] [--scene <id>] [--force]');
  const narrationFile = values.narration ?? path.join(VIDEO_ROOT, 'narration', `${t}.mn.json`);
  const n = JSON.parse(readFileSync(narrationFile, 'utf8')) as NarrationFile;
  const outDir = values.out ?? path.join(VIDEO_ROOT, 'out', 'audio', t);
  const model = values.model ?? process.env.ELEVENLABS_MODEL ?? 'eleven_v3';
  const voice = values.voice ?? '';
  const format = values.format ?? 'mp3_44100_128';
  const key = process.env.ELEVENLABS_API_KEY ?? '';
  let requests = sceneRequests(n, outDir, voice, model);
  if (values.scene) requests = requests.filter((r) => r.scene === values.scene);
  if (!requests.length) throw new Error('no scenes to synthesise');

  const manifestFile = path.join(outDir, 'manifest.json');
  const manifest: Record<string, string> = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
  const todo = requests.filter((r) => values.force || manifest[r.scene] !== r.hash || !existsSync(r.file));
  const chars = todo.reduce((sum, r) => sum + r.text.length, 0);

  const live = !!key && !!voice;
  console.log(`${live ? 'ElevenLabs' : 'DRY RUN'} · ${t} · model ${model} · voice ${voice || '(none)'} · ${todo.length}/${requests.length} scenes · ${chars} characters`);
  for (const r of requests) {
    const skip = !todo.includes(r);
    console.log(`  ${skip ? '=' : '+'} ${r.scene.padEnd(18)} ~${(estimateSpeechMs(r.text) / 1000).toFixed(1)} s  ${path.relative(VIDEO_ROOT, r.file)}`);
    if (!live && !skip) console.log(`      «${r.text}»`);
  }
  if (!live) {
    console.log(
      `\nNothing was sent. To synthesise, set ELEVENLABS_API_KEY in the environment and pass --voice <voice_id>.` +
        `\nThe API bills by character (${chars} characters for this run). Until audio exists, the render times scenes from estimated reading speed.`,
    );
    return;
  }

  mkdirSync(outDir, { recursive: true });
  const durationsFile = path.join(outDir, 'durations.json');
  const durations: Record<string, number> = existsSync(durationsFile) ? JSON.parse(readFileSync(durationsFile, 'utf8')) : {};
  for (const r of todo) {
    const audio = await synthesise(r, { key, voice, model, format, language: values.language, stability: values.stability ? Number(values.stability) : undefined });
    writeFileSync(r.file, audio);
    durations[r.scene] = probeDurationMs(r.file);
    manifest[r.scene] = r.hash;
    // Persist after every scene so an interrupted run keeps what it paid for.
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
    writeFileSync(durationsFile, JSON.stringify(durations, null, 2) + '\n');
    console.log(`  ✓ ${r.scene}: ${(durations[r.scene] / 1000).toFixed(2)} s, ${(audio.length / 1024).toFixed(0)} KiB`);
  }
  console.log(`audio in ${path.relative(process.cwd(), outDir)} — render with: npm --prefix video run render -- --tutorial ${t}`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
