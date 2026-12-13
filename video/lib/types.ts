// Shared, serialisable types for the tutorial pipeline. Pure module: no Node, Playwright or Remotion imports,
// so the recorder, the render CLI, the Remotion composition and the unit tests can all import it.

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Recording presets. Coordinates in the timeline are CSS pixels of `viewport`. */
export type PresetName = 'landscape' | 'portrait' | 'phone';

/** Every event time is milliseconds since the start of the raw video. */
export type TimelineEvent =
  | { type: 'scene'; t: number; id: string; title?: string }
  | { type: 'move'; t: number; end: number; from: Point; to: Point; label?: string; box?: Box }
  | { type: 'click'; t: number; x: number; y: number; label?: string; box?: Box }
  | { type: 'type'; t: number; end: number; label?: string; box?: Box; chars: number; secret?: boolean }
  | { type: 'mark'; t: number; name: string; box: Box }
  | { type: 'scroll'; t: number; end: number; dy: number }
  | { type: 'pause'; t: number; end: number }
  | { type: 'warn'; t: number; message: string };

export interface TimelineScene {
  id: string;
  title?: string;
  start: number;
  end: number;
}

export interface Timeline {
  version: 1;
  tutorial: string;
  preset: PresetName;
  /** Browser viewport in CSS px (the coordinate space of every event). */
  viewport: Size;
  /** Raw video frame size in px. */
  video: Size;
  /** Where the cursor rests before the first move (CSS px). */
  cursorStart: Point;
  startedAt: string;
  durationMs: number;
  events: TimelineEvent[];
  scenes: TimelineScene[];
  /** Soft failures (a selector was not found). Empty for a clean take. */
  warnings: string[];
}

// ---------------------------------------------------------------------------------------------------------
// Narration

/** A narration line: plain text (spoken and shown) or text for subtitles plus a respelling for TTS. */
export type NarrationLine = string | { text: string; say?: string };

export interface NarrationFile {
  tutorial: string;
  language: 'mn';
  /** Human notes for the voice actor / TTS operator. Not spoken. */
  notes?: string;
  /** Scene id → lines. `intro` and `outro` belong to the title cards. */
  scenes: Record<string, NarrationLine[]>;
}

/** Audio measured per scene (from ElevenLabs or a manual recording). */
export interface SceneAudio {
  /** Path relative to the render's public dir. */
  src: string;
  durationMs: number;
}

// ---------------------------------------------------------------------------------------------------------
// Per-tutorial configuration (video/config/<tutorial>.json)

export type EasingName = 'linear' | 'in' | 'out' | 'inOut';
export type HoldAt = 'end' | 'start' | number;

export interface ZoomConfig {
  /**
   * `click` (first click of the scene), `click:N` (N-th click, 0-based), `label:<label>` (first move/click/type
   * on that element label), `mark:<name>` (a `rec.mark()` box) or an explicit box in CSS px of the viewport.
   */
  target: string | Box;
  /** Fixed scale. Omit to fit the target box (plus padding) up to `maxScale`. */
  scale?: number;
  padding?: number;
  maxScale?: number;
  /** When the zoom starts: at the target event (default for event targets), at scene start, or ms after scene start. */
  start?: 'event' | 'scene' | number;
  /** When the zoom ends: scene end (default), at the target event end, or ms after scene start. */
  end?: 'event' | 'scene' | number;
  /** Lead before the target event, ms. */
  leadMs?: number;
  inMs?: number;
  outMs?: number;
  easing?: EasingName;
}

export interface SceneConfig {
  id: string;
  /** Where to freeze the picture when narration is longer than the recorded action. */
  hold?: HoldAt;
  /** Allow speeding a scene up (≤ this rate) when the action is longer than the narration. 1 = never. */
  maxSpeed?: number;
  /** Minimum on-screen time, ms. */
  minMs?: number;
  zoom?: ZoomConfig | ZoomConfig[];
}

export interface TutorialConfig {
  tutorial: string;
  /** Composition size: landscape 1920×1080, portrait/phone 1080×1920. Must match the recording preset. */
  preset: PresetName;
  fps: number;
  intro: { minMs: number };
  outro: { minMs: number };
  subtitles: { burnIn: boolean; maxLineChars: number; maxLines: number };
  narration: { leadMs: number; tailMs: number; charsPerSecond: number };
  defaults: { hold: HoldAt; maxSpeed: number; zoomInMs: number; zoomOutMs: number; easing: EasingName };
  scenes: SceneConfig[];
}

// ---------------------------------------------------------------------------------------------------------
// Render plan (all ms are OUTPUT time unless named src*)

export type Segment =
  | { kind: 'card'; which: 'intro' | 'outro'; outStart: number; outEnd: number }
  | { kind: 'play'; outStart: number; outEnd: number; srcStart: number; srcEnd: number; rate: number }
  /** `image`: a still extracted at srcAt by the render CLI (exact freeze frame); without it the composition uses <Freeze>. */
  | { kind: 'hold'; outStart: number; outEnd: number; srcAt: number; image?: string };

export interface PlannedScene {
  id: string;
  outStart: number;
  outEnd: number;
  srcStart: number;
  srcEnd: number;
  /** Narration/audio starts here (output ms). */
  voiceStart: number;
}

export interface Transform {
  scale: number;
  /** Top-left of the visible region, in composition px (before scaling). */
  left: number;
  top: number;
}

export interface ZoomWindow {
  start: number;
  end: number;
  inMs: number;
  outMs: number;
  easing: EasingName;
  transform: Transform;
}

export interface Cue {
  start: number;
  end: number;
  text: string;
}

export interface CursorMove {
  t: number;
  end: number;
  from: Point;
  to: Point;
}

export interface PlannedClick {
  /** Source ms and output ms of the click. */
  src: number;
  out: number;
  x: number;
  y: number;
}

export interface FontFace {
  family: string;
  src: string;
  weight: string;
  unicodeRange?: string;
}

/** Everything the Remotion composition needs, JSON-serialisable (passed as inputProps). */
export interface RenderProps {
  tutorial: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  /** Normalised screen recording (relative to the public dir) and its pixel size. */
  video: { src: string; width: number; height: number };
  segments: Segment[];
  scenes: PlannedScene[];
  /** Composition px per CSS px of the recorded viewport (cursor and ripple sizing). */
  cssScale: number;
  /** Arrow cursor for desktop presets, touch dot for the phone preset. */
  pointer: 'arrow' | 'touch';
  cursorStart: Point;
  cursorMoves: CursorMove[];
  clicks: PlannedClick[];
  zooms: ZoomWindow[];
  cues: Cue[];
  burnSubtitles: boolean;
  audio: { src: string; startMs: number; durationMs: number }[];
  cards: {
    intro: { index: string; title: string; subtitle: string; notes: string[] };
    outro: { title: string; subtitle: string; notes: string[] };
  };
  fonts: FontFace[];
}
