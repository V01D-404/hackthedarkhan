// Scene timing: align the recorded action of each scene with its narration. When the voice is longer than the
// action, the picture holds (freeze frame) at the configured point; when the action is longer, it may be sped
// up to `maxSpeed`, otherwise it plays at 1× with silence. Time before the first and after the last scene is
// trimmed. Title cards are separate segments at both ends.
import type { HoldAt, PlannedScene, Segment, TimelineScene } from './types';

export interface SceneTiming {
  scene: TimelineScene;
  /** Required output length for the narration (lead + speech + tail), ms. 0 = no narration. */
  needMs: number;
  hold: HoldAt;
  maxSpeed: number;
  minMs?: number;
  /** Narration lead inside the scene, ms. */
  leadMs: number;
}

export interface TimingPlan {
  segments: Segment[];
  scenes: PlannedScene[];
  totalMs: number;
}

/** Smallest step back from a scene end so a freeze frame still shows that scene. */
const HOLD_EPSILON_MS = 40;

export function planTiming(items: SceneTiming[], introMs: number, outroMs: number): TimingPlan {
  const segments: Segment[] = [];
  const scenes: PlannedScene[] = [];
  let out = 0;
  if (introMs > 0) {
    segments.push({ kind: 'card', which: 'intro', outStart: 0, outEnd: introMs });
    out = introMs;
  }
  for (const item of items) {
    const { scene } = item;
    const srcLen = Math.max(0, scene.end - scene.start);
    const need = Math.max(item.needMs, item.minMs ?? 0);
    const outStart = out;
    if (srcLen === 0 && need === 0) continue;
    if (need <= srcLen) {
      const rate = item.maxSpeed > 1 && need > 0 ? Math.min(item.maxSpeed, srcLen / need) : 1;
      const len = srcLen / rate;
      segments.push({ kind: 'play', outStart: out, outEnd: out + len, srcStart: scene.start, srcEnd: scene.end, rate });
      out += len;
    } else {
      const extra = need - srcLen;
      const holdAt = resolveHold(item.hold, scene.start, scene.end);
      if (holdAt > scene.start) {
        segments.push({ kind: 'play', outStart: out, outEnd: out + (holdAt - scene.start), srcStart: scene.start, srcEnd: holdAt, rate: 1 });
        out += holdAt - scene.start;
      }
      const freezeAt = Math.max(scene.start, Math.min(holdAt, scene.end - HOLD_EPSILON_MS));
      segments.push({ kind: 'hold', outStart: out, outEnd: out + extra, srcAt: freezeAt });
      out += extra;
      if (scene.end > holdAt) {
        segments.push({ kind: 'play', outStart: out, outEnd: out + (scene.end - holdAt), srcStart: holdAt, srcEnd: scene.end, rate: 1 });
        out += scene.end - holdAt;
      }
    }
    scenes.push({
      id: scene.id,
      outStart,
      outEnd: out,
      srcStart: scene.start,
      srcEnd: scene.end,
      voiceStart: outStart + Math.min(item.leadMs, Math.max(0, out - outStart)),
    });
  }
  if (outroMs > 0) {
    segments.push({ kind: 'card', which: 'outro', outStart: out, outEnd: out + outroMs });
    out += outroMs;
  }
  return { segments, scenes, totalMs: out };
}

function resolveHold(hold: HoldAt, start: number, end: number) {
  if (hold === 'start') return start;
  if (hold === 'end') return end;
  return Math.min(end, Math.max(start, start + hold));
}

/** Output time of a source instant. Instants in a trimmed gap snap to the next scene (or the end). */
export function srcToOut(segments: Segment[], t: number): number {
  let last = 0;
  for (const s of segments) {
    if (s.kind === 'play') {
      if (t >= s.srcStart && t < s.srcEnd) return s.outStart + (t - s.srcStart) / s.rate;
      if (t < s.srcStart) return s.outStart;
      last = s.outEnd;
    } else if (s.kind === 'hold') {
      if (t === s.srcAt) return s.outStart;
    }
  }
  return last;
}

/** Source time shown at an output instant, or null while a title card is shown. */
export function outToSrc(segments: Segment[], t: number): number | null {
  for (const s of segments) {
    if (t >= s.outStart && t < s.outEnd) {
      if (s.kind === 'card') return null;
      if (s.kind === 'hold') return s.srcAt;
      return s.srcStart + (t - s.outStart) * s.rate;
    }
  }
  return null;
}
