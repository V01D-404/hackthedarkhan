// Timeline helpers (pure).
import type { Timeline, TimelineEvent } from './types';

/** Shift every timeline time by `offsetMs` (recorder clock → video clock), clamped at 0. */
export function shiftTimeline(t: Timeline, offsetMs: number): Timeline {
  if (!offsetMs) return t;
  const s = (v: number) => Math.max(0, v + offsetMs);
  const events = t.events.map((e): TimelineEvent => {
    const moved = { ...e, t: s(e.t) } as TimelineEvent;
    if ('end' in moved && typeof moved.end === 'number') (moved as { end: number }).end = s(moved.end);
    return moved;
  });
  return {
    ...t,
    durationMs: s(t.durationMs),
    events,
    scenes: t.scenes.map((x) => ({ ...x, start: s(x.start), end: s(x.end) })),
  };
}

/** Clip scenes to the real video length (the last frames can be missing when the browser closes). */
export function clipToVideo(t: Timeline, videoMs: number): Timeline {
  return {
    ...t,
    scenes: t.scenes
      .map((x) => ({ ...x, start: Math.min(x.start, videoMs), end: Math.min(x.end, videoMs) }))
      .filter((x) => x.end > x.start),
  };
}

export function assertTimeline(v: unknown, file: string): Timeline {
  const t = v as Timeline;
  if (!t || t.version !== 1 || !Array.isArray(t.events) || !Array.isArray(t.scenes) || !t.viewport || !t.video) {
    throw new Error(`${file}: not a version 1 recording timeline`);
  }
  return t;
}
