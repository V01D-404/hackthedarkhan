// Build the full render plan (Remotion inputProps) from a recording timeline, the tutorial config, the
// narration and measured audio. Pure and deterministic: unit-tested and shared by render and subtitle CLIs.
import { PRESETS } from './config';
import { planTiming, srcToOut, type SceneTiming } from './segments';
import { narrationMs, normaliseCues, sceneCues } from './subtitles';
import { scaleBox, zoomTransform } from './zoom';
import type {
  Box,
  Cue,
  FontFace,
  NarrationFile,
  NarrationLine,
  PlannedScene,
  RenderProps,
  SceneAudio,
  SceneConfig,
  Timeline,
  TimelineEvent,
  TutorialConfig,
  ZoomConfig,
  ZoomWindow,
} from './types';

export interface PlanInput {
  timeline: Timeline;
  config: TutorialConfig;
  narration?: NarrationFile;
  /** Scene id (including intro/outro) → measured audio. */
  audio?: Record<string, SceneAudio>;
  videoSrc: string;
  cards: RenderProps['cards'];
  fonts?: FontFace[];
}

export interface PlanResult {
  props: RenderProps;
  warnings: string[];
}

type Located = Extract<TimelineEvent, { type: 'move' | 'click' | 'type' | 'mark' }>;

/** Events of one scene (source time window [start, end)). */
export function sceneEvents(timeline: Timeline, id: string): TimelineEvent[] {
  const scene = timeline.scenes.find((s) => s.id === id);
  if (!scene) return [];
  return timeline.events.filter((e) => e.t >= scene.start && e.t < scene.end && e.type !== 'scene');
}

/** Find the event a zoom target names inside a scene. */
export function findTarget(events: TimelineEvent[], target: string): Located | undefined {
  const located = events.filter((e): e is Located => ['move', 'click', 'type', 'mark'].includes(e.type));
  if (target === 'click') return located.find((e) => e.type === 'click');
  const nth = /^click:(\d+)$/.exec(target);
  if (nth) return located.filter((e) => e.type === 'click')[Number(nth[1])];
  if (target.startsWith('label:')) {
    const label = target.slice(6);
    return located.find((e) => e.type !== 'mark' && e.label === label && !!e.box);
  }
  if (target.startsWith('mark:')) {
    const name = target.slice(5);
    return located.find((e) => e.type === 'mark' && e.name === name);
  }
  return undefined;
}

function boxOf(e: Located): Box | undefined {
  if (e.type === 'mark') return e.box;
  if (e.box) return e.box;
  if (e.type === 'click') return { x: e.x - 60, y: e.y - 30, width: 120, height: 60 };
  return undefined;
}

export function buildPlan(input: PlanInput): PlanResult {
  const { timeline, config } = input;
  const warnings: string[] = [...timeline.warnings.map((w) => 'recording: ' + w)];
  const preset = PRESETS[config.preset];
  if (timeline.preset !== config.preset) warnings.push(`config preset ${config.preset} ≠ recording preset ${timeline.preset}`);
  const comp = preset.composition;
  // CSS px of the viewport → composition px.
  const k = comp.width / timeline.viewport.width;
  const n = config.narration;
  const lines = (id: string): NarrationLine[] => input.narration?.scenes[id] ?? [];
  const audio = input.audio ?? {};
  const sceneConfig = new Map<string, SceneConfig>(config.scenes.map((s) => [s.id, s]));

  for (const s of config.scenes) if (!timeline.scenes.some((t) => t.id === s.id)) warnings.push(`config scene "${s.id}" is not in the recording`);
  for (const id of Object.keys(input.narration?.scenes ?? {})) {
    if (id !== 'intro' && id !== 'outro' && !timeline.scenes.some((t) => t.id === id)) warnings.push(`narration scene "${id}" is not in the recording`);
  }
  for (const t of timeline.scenes) if (!lines(t.id).length) warnings.push(`scene "${t.id}" has no narration`);

  const need = (id: string) => {
    const l = lines(id);
    if (!l.length) return 0;
    return n.leadMs + narrationMs(l, audio[id]?.durationMs, n.charsPerSecond, config.subtitles.maxLineChars, config.subtitles.maxLines) + n.tailMs;
  };
  const introMs = Math.max(config.intro.minMs, need('intro'));
  const outroMs = Math.max(config.outro.minMs, need('outro'));
  const items: SceneTiming[] = timeline.scenes.map((scene) => {
    const c = sceneConfig.get(scene.id);
    return {
      scene,
      needMs: need(scene.id),
      hold: c?.hold ?? config.defaults.hold,
      maxSpeed: c?.maxSpeed ?? config.defaults.maxSpeed,
      minMs: c?.minMs,
      leadMs: n.leadMs,
    };
  });
  const timing = planTiming(items, introMs, outroMs);
  const voiced: PlannedScene[] = [
    { id: 'intro', outStart: 0, outEnd: introMs, srcStart: 0, srcEnd: 0, voiceStart: n.leadMs },
    ...timing.scenes,
    { id: 'outro', outStart: timing.totalMs - outroMs, outEnd: timing.totalMs, srcStart: 0, srcEnd: 0, voiceStart: timing.totalMs - outroMs + n.leadMs },
  ];

  const cues: Cue[] = normaliseCues(
    voiced.flatMap((s) =>
      sceneCues({
        lines: lines(s.id),
        start: s.voiceStart,
        audioMs: audio[s.id]?.durationMs,
        charsPerSecond: n.charsPerSecond,
        maxLineChars: config.subtitles.maxLineChars,
        maxLines: config.subtitles.maxLines,
      }),
    ),
  );
  const audioTracks = voiced
    .filter((s) => audio[s.id])
    .map((s) => ({ src: audio[s.id].src, startMs: s.voiceStart, durationMs: audio[s.id].durationMs }));

  const moves = timeline.events
    .filter((e): e is Extract<TimelineEvent, { type: 'move' }> => e.type === 'move')
    .map((m) => ({ t: m.t, end: m.end, from: { x: m.from.x * k, y: m.from.y * k }, to: { x: m.to.x * k, y: m.to.y * k } }));
  const kept = (t: number) => timing.scenes.some((s) => t >= s.srcStart && t < s.srcEnd);
  const clicks = timeline.events
    .filter((e): e is Extract<TimelineEvent, { type: 'click' }> => e.type === 'click' && kept(e.t))
    .map((c) => ({ src: c.t, out: srcToOut(timing.segments, c.t), x: c.x * k, y: c.y * k }));

  const zooms: ZoomWindow[] = [];
  for (const planned of timing.scenes) {
    const c = sceneConfig.get(planned.id);
    if (!c?.zoom) continue;
    const events = sceneEvents(timeline, planned.id);
    for (const z of Array.isArray(c.zoom) ? c.zoom : [c.zoom]) {
      const w = zoomWindow(z, planned, events, timing.segments, config, k, comp);
      if (typeof w === 'string') warnings.push(`scene "${planned.id}": ${w}`);
      else zooms.push(w);
    }
  }

  const fps = config.fps;
  return {
    warnings,
    props: {
      tutorial: config.tutorial,
      fps,
      width: comp.width,
      height: comp.height,
      durationInFrames: Math.max(1, Math.ceil((timing.totalMs / 1000) * fps)),
      video: { src: input.videoSrc, width: timeline.video.width, height: timeline.video.height },
      segments: timing.segments,
      scenes: timing.scenes,
      cssScale: k,
      pointer: preset.mobile ? 'touch' : 'arrow',
      cursorStart: { x: timeline.cursorStart.x * k, y: timeline.cursorStart.y * k },
      cursorMoves: moves,
      clicks,
      zooms,
      cues,
      burnSubtitles: config.subtitles.burnIn,
      audio: audioTracks,
      cards: input.cards,
      fonts: input.fonts ?? [],
    },
  };
}

function zoomWindow(
  z: ZoomConfig,
  scene: PlannedScene,
  events: TimelineEvent[],
  segments: RenderProps['segments'],
  config: TutorialConfig,
  k: number,
  comp: { width: number; height: number },
): ZoomWindow | string {
  let box: Box | undefined;
  let event: Located | undefined;
  if (typeof z.target === 'string') {
    event = findTarget(events, z.target);
    if (!event) return `zoom target ${z.target} not found`;
    box = boxOf(event);
    if (!box) return `zoom target ${z.target} has no bounding box`;
  } else box = z.target;
  const transform = zoomTransform(scaleBox(box, k), comp, { scale: z.scale, padding: (z.padding ?? 48) * k, maxScale: z.maxScale });
  const at = (v: ZoomConfig['start'], fallback: number, isEnd: boolean) => {
    if (typeof v === 'number') return scene.outStart + v;
    if (v === 'scene') return isEnd ? scene.outEnd : scene.outStart;
    if (v === 'event' && event) {
      const t = 'end' in event && isEnd ? event.end : event.t;
      return srcToOut(segments, t) + (isEnd ? 600 : -(z.leadMs ?? 400));
    }
    return fallback;
  };
  const defaultStart = event ? at('event', scene.outStart, false) : scene.outStart;
  const start = Math.max(scene.outStart, at(z.start, defaultStart, false));
  const end = Math.min(scene.outEnd, Math.max(start + 200, at(z.end, scene.outEnd, true)));
  const span = end - start;
  const inMs = Math.min(z.inMs ?? config.defaults.zoomInMs, span / 2);
  const outMs = Math.min(z.outMs ?? config.defaults.zoomOutMs, span / 2);
  return { start, end, inMs, outMs, easing: z.easing ?? config.defaults.easing, transform };
}
