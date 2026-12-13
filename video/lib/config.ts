// Tutorial config defaults and validation (plain checks; the video package has no schema library).
import type { Box, HoldAt, PresetName, Size, TutorialConfig, ZoomConfig } from './types';

export const PRESETS: Record<PresetName, { viewport: Size; video: Size; composition: Size; deviceScaleFactor: number; mobile: boolean }> = {
  landscape: { viewport: { width: 1920, height: 1080 }, video: { width: 1920, height: 1080 }, composition: { width: 1920, height: 1080 }, deviceScaleFactor: 1, mobile: false },
  portrait: { viewport: { width: 1080, height: 1920 }, video: { width: 1080, height: 1920 }, composition: { width: 1080, height: 1920 }, deviceScaleFactor: 1, mobile: false },
  // 390 CSS px wide phone layout (the app's mobile breakpoint), 9:16, captured sharp at 1080×1920: Chromium's
  // screencast is in CSS px, so the recorder also launches with --force-device-scale-factor=1080/390.
  phone: { viewport: { width: 390, height: 693 }, video: { width: 1080, height: 1920 }, composition: { width: 1080, height: 1920 }, deviceScaleFactor: 1080 / 390, mobile: true },
};

export const DEFAULT_CONFIG: Omit<TutorialConfig, 'tutorial' | 'scenes'> = {
  preset: 'landscape',
  fps: 30,
  intro: { minMs: 3500 },
  outro: { minMs: 4000 },
  subtitles: { burnIn: true, maxLineChars: 42, maxLines: 2 },
  narration: { leadMs: 350, tailMs: 450, charsPerSecond: 14 },
  defaults: { hold: 'end', maxSpeed: 1, zoomInMs: 700, zoomOutMs: 600, easing: 'inOut' },
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isBox = (v: unknown): v is Box =>
  isObj(v) && ['x', 'y', 'width', 'height'].every((k) => typeof v[k] === 'number' && Number.isFinite(v[k] as number));

function checkHold(v: unknown, where: string): HoldAt | undefined {
  if (v === undefined) return undefined;
  if (v === 'end' || v === 'start' || (typeof v === 'number' && v >= 0)) return v;
  throw new Error(`${where}: hold must be "end", "start" or ms ≥ 0`);
}

function checkZoom(v: unknown, where: string): ZoomConfig {
  if (!isObj(v)) throw new Error(`${where}: zoom must be an object`);
  const t = v.target;
  if (!(isBox(t) || (typeof t === 'string' && /^(click(:\d+)?|label:.+|mark:.+)$/.test(t)))) {
    throw new Error(`${where}: zoom.target must be click, click:N, label:<label>, mark:<name> or {x,y,width,height}`);
  }
  for (const k of ['scale', 'padding', 'maxScale', 'leadMs', 'inMs', 'outMs'] as const) {
    if (v[k] !== undefined && (typeof v[k] !== 'number' || (v[k] as number) < 0)) throw new Error(`${where}: zoom.${k} must be a number ≥ 0`);
  }
  if (v.scale !== undefined && (v.scale as number) < 1) throw new Error(`${where}: zoom.scale must be ≥ 1`);
  for (const k of ['start', 'end'] as const) {
    const x = v[k];
    if (x !== undefined && x !== 'scene' && x !== 'event' && typeof x !== 'number') throw new Error(`${where}: zoom.${k} must be scene, event or ms`);
  }
  if (v.easing !== undefined && !['linear', 'in', 'out', 'inOut'].includes(v.easing as string)) throw new Error(`${where}: bad easing`);
  return v as unknown as ZoomConfig;
}

/** Merge a parsed JSON config with defaults and validate it. Throws with a readable path on errors. */
export function parseConfig(raw: unknown, file = 'config'): TutorialConfig {
  if (!isObj(raw)) throw new Error(`${file}: expected an object`);
  if (typeof raw.tutorial !== 'string' || !raw.tutorial) throw new Error(`${file}: "tutorial" is required`);
  if (!Array.isArray(raw.scenes)) throw new Error(`${file}: "scenes" must be an array`);
  const preset = (raw.preset ?? DEFAULT_CONFIG.preset) as PresetName;
  if (!(preset in PRESETS)) throw new Error(`${file}: preset must be landscape, portrait or phone`);
  const merged: TutorialConfig = {
    tutorial: raw.tutorial,
    preset,
    fps: typeof raw.fps === 'number' ? raw.fps : DEFAULT_CONFIG.fps,
    intro: { ...DEFAULT_CONFIG.intro, ...(isObj(raw.intro) ? raw.intro : {}) },
    outro: { ...DEFAULT_CONFIG.outro, ...(isObj(raw.outro) ? raw.outro : {}) },
    subtitles: { ...DEFAULT_CONFIG.subtitles, ...(isObj(raw.subtitles) ? raw.subtitles : {}) },
    narration: { ...DEFAULT_CONFIG.narration, ...(isObj(raw.narration) ? raw.narration : {}) },
    defaults: { ...DEFAULT_CONFIG.defaults, ...(isObj(raw.defaults) ? raw.defaults : {}) },
    scenes: [],
  } as TutorialConfig;
  if (![24, 25, 30, 50, 60].includes(merged.fps)) throw new Error(`${file}: fps must be 24, 25, 30, 50 or 60`);
  checkHold(merged.defaults.hold, `${file}.defaults`);
  const seen = new Set<string>();
  merged.scenes = raw.scenes.map((s, i) => {
    const where = `${file}.scenes[${i}]`;
    if (!isObj(s) || typeof s.id !== 'string' || !s.id) throw new Error(`${where}: "id" is required`);
    if (seen.has(s.id)) throw new Error(`${where}: duplicate scene id ${s.id}`);
    seen.add(s.id);
    if (s.maxSpeed !== undefined && (typeof s.maxSpeed !== 'number' || s.maxSpeed < 1 || s.maxSpeed > 3)) {
      throw new Error(`${where}: maxSpeed must be between 1 and 3`);
    }
    const zoom = s.zoom === undefined ? undefined : Array.isArray(s.zoom) ? s.zoom.map((z, j) => checkZoom(z, `${where}.zoom[${j}]`)) : checkZoom(s.zoom, where);
    return {
      id: s.id,
      hold: checkHold(s.hold, where),
      maxSpeed: s.maxSpeed as number | undefined,
      minMs: typeof s.minMs === 'number' ? s.minMs : undefined,
      zoom,
    };
  });
  return merged;
}
