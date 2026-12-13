// Cursor path re-synthesis: the raw video has no cursor, so the composition draws one from the logged moves.
import { ease } from './zoom';
import type { CursorMove, PlannedClick, Point } from './types';

/** Cursor position at source time `t` (ms), easing every logged move with ease-in-out. */
export function cursorAt(moves: CursorMove[], start: Point, t: number): Point {
  let current: CursorMove | undefined;
  for (const m of moves) {
    if (m.t <= t) current = m;
    else break;
  }
  if (!current) return start;
  if (t >= current.end || current.end <= current.t) return current.to;
  const p = ease('inOut', (t - current.t) / (current.end - current.t));
  return { x: current.from.x + (current.to.x - current.from.x) * p, y: current.from.y + (current.to.y - current.from.y) * p };
}

/** Active click ripples at output time `t`: progress 0..1 over `durationMs` after each click. */
export function ripplesAt(clicks: PlannedClick[], t: number, durationMs = 650) {
  return clicks
    .filter((c) => t >= c.out && t < c.out + durationMs)
    .map((c) => ({ x: c.x, y: c.y, progress: (t - c.out) / durationMs }));
}

/** Cursor press scale: dips to 0.82 around a click and springs back. */
export function pressScale(clicks: PlannedClick[], t: number, windowMs = 220) {
  for (const c of clicks) {
    const d = t - c.out;
    if (d > -windowMs / 2 && d < windowMs) {
      const p = d < 0 ? 1 + d / (windowMs / 2) : 1 - d / windowMs;
      return 1 - 0.18 * Math.max(0, p);
    }
  }
  return 1;
}
