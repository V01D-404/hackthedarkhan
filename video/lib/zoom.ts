// Zoom/pan math. Pure: used by the plan builder, the Remotion composition and the unit tests.
import type { Box, EasingName, Size, Transform, ZoomWindow } from './types';

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export function ease(name: EasingName, p: number): number {
  const x = clamp(p, 0, 1);
  switch (name) {
    case 'linear':
      return x;
    case 'in':
      return x * x * x;
    case 'out':
      return 1 - (1 - x) ** 3;
    case 'inOut':
    default:
      return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  }
}

export const IDENTITY: Transform = { scale: 1, left: 0, top: 0 };

/**
 * The transform that brings `box` into view inside `frame` (both in the same px space).
 * Auto scale fits the box plus padding, clamped to [1, maxScale]. The visible region never leaves the frame.
 */
export function zoomTransform(
  box: Box,
  frame: Size,
  opts: { scale?: number; padding?: number; maxScale?: number } = {},
): Transform {
  const padding = opts.padding ?? 48;
  const maxScale = opts.maxScale ?? 2.2;
  const fit = Math.min(frame.width / (box.width + 2 * padding), frame.height / (box.height + 2 * padding));
  const scale = clamp(opts.scale ?? fit, 1, Math.max(1, opts.scale ?? maxScale));
  const viewW = frame.width / scale;
  const viewH = frame.height / scale;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return {
    scale,
    left: clamp(cx - viewW / 2, 0, frame.width - viewW),
    top: clamp(cy - viewH / 2, 0, frame.height - viewH),
  };
}

export function lerpTransform(a: Transform, b: Transform, p: number): Transform {
  // Interpolating the visible region (not the CSS translate) keeps the target steady while scaling.
  return {
    scale: a.scale + (b.scale - a.scale) * p,
    left: a.left + (b.left - a.left) * p,
    top: a.top + (b.top - a.top) * p,
  };
}

/**
 * Transform at output time `t`. Windows are sorted by start. A window that starts before (or exactly when) the
 * previous one ends is "chained": it pans from the previous transform instead of zooming out to the full frame.
 */
export function zoomAt(windows: ZoomWindow[], t: number): Transform {
  const list = [...windows].sort((a, b) => a.start - b.start);
  let index = -1;
  for (let i = 0; i < list.length; i++) if (list[i].start <= t) index = i;
  if (index < 0) return IDENTITY;
  const w = list[index];
  if (t >= w.end) return IDENTITY;
  const prev = index > 0 ? list[index - 1] : undefined;
  const next = list[index + 1];
  const from = prev && prev.end >= w.start ? prev.transform : IDENTITY;
  const chainedNext = next && next.start <= w.end;
  if (w.inMs > 0 && t < w.start + w.inMs) return lerpTransform(from, w.transform, ease(w.easing, (t - w.start) / w.inMs));
  if (!chainedNext && w.outMs > 0 && t > w.end - w.outMs) {
    return lerpTransform(w.transform, IDENTITY, ease(w.easing, (t - (w.end - w.outMs)) / w.outMs));
  }
  return w.transform;
}

/** Map a point in frame px through a transform (where it appears on screen). */
export function project(t: Transform, x: number, y: number) {
  return { x: (x - t.left) * t.scale, y: (y - t.top) * t.scale };
}

/** Scale a CSS-px box of the viewport into video/composition px. */
export function scaleBox(box: Box, factor: number): Box {
  return { x: box.x * factor, y: box.y * factor, width: box.width * factor, height: box.height * factor };
}
