import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cursorAt, pressScale, ripplesAt } from '../lib/cursor';
import { outToSrc, planTiming, srcToOut } from '../lib/segments';
import { ease, IDENTITY, lerpTransform, project, zoomAt, zoomTransform } from '../lib/zoom';
import type { ZoomWindow } from '../lib/types';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('easing endpoints and symmetry', () => {
  for (const name of ['linear', 'in', 'out', 'inOut'] as const) {
    near(ease(name, 0), 0);
    near(ease(name, 1), 1);
    near(ease(name, -1), 0);
    near(ease(name, 2), 1);
  }
  near(ease('inOut', 0.5), 0.5);
  near(ease('inOut', 0.25) + ease('inOut', 0.75), 1);
});

test('zoomTransform fits the box, clamps scale and never leaves the frame', () => {
  const frame = { width: 1920, height: 1080 };
  const t = zoomTransform({ x: 900, y: 500, width: 120, height: 40 }, frame, { padding: 0, maxScale: 2 });
  assert.equal(t.scale, 2);
  near(t.left, 960 - 480);
  near(t.top, 520 - 270);
  // Box in the corner: the visible region is pushed back inside the frame.
  const corner = zoomTransform({ x: 0, y: 0, width: 100, height: 50 }, frame, { scale: 2 });
  assert.deepEqual(corner, { scale: 2, left: 0, top: 0 });
  const far = zoomTransform({ x: 1850, y: 1040, width: 60, height: 30 }, frame, { scale: 2 });
  near(far.left, 1920 - 960);
  near(far.top, 1080 - 540);
  // A box larger than the frame never zooms out below 1.
  assert.equal(zoomTransform({ x: 0, y: 0, width: 4000, height: 3000 }, frame).scale, 1);
  // The box centre lands in the middle of the screen when not clamped.
  const p = project(t, 960, 520);
  near(p.x, 960);
  near(p.y, 540);
});

test('zoomAt ramps in, holds, ramps out and chains windows', () => {
  const a = zoomTransform({ x: 100, y: 100, width: 200, height: 100 }, { width: 1920, height: 1080 }, { scale: 2 });
  const b = zoomTransform({ x: 1400, y: 700, width: 200, height: 100 }, { width: 1920, height: 1080 }, { scale: 1.5 });
  const w1: ZoomWindow = { start: 1000, end: 3000, inMs: 500, outMs: 500, easing: 'linear', transform: a };
  assert.deepEqual(zoomAt([w1], 500), IDENTITY);
  near(zoomAt([w1], 1250).scale, 1.5);
  assert.deepEqual(zoomAt([w1], 2000), a);
  near(zoomAt([w1], 2750).scale, 1.5);
  assert.deepEqual(zoomAt([w1], 3000), IDENTITY);
  // Chained: w2 starts when w1 ends → w1 does not zoom out, w2 pans from a to b.
  const w2: ZoomWindow = { start: 3000, end: 5000, inMs: 1000, outMs: 0, easing: 'linear', transform: b };
  assert.deepEqual(zoomAt([w2, w1], 2900), a);
  const mid = zoomAt([w1, w2], 3500);
  const expected = lerpTransform(a, b, 0.5);
  near(mid.scale, expected.scale);
  near(mid.left, expected.left);
  near(mid.top, expected.top);
});

test('cursorAt eases between logged moves and rests between them', () => {
  const moves = [
    { t: 1000, end: 2000, from: { x: 0, y: 0 }, to: { x: 100, y: 200 } },
    { t: 3000, end: 3500, from: { x: 100, y: 200 }, to: { x: 300, y: 200 } },
  ];
  assert.deepEqual(cursorAt(moves, { x: 5, y: 5 }, 500), { x: 5, y: 5 });
  assert.deepEqual(cursorAt(moves, { x: 5, y: 5 }, 1500), { x: 50, y: 100 });
  assert.ok(cursorAt(moves, { x: 5, y: 5 }, 1200).x < 20, 'ease-in start is slow');
  assert.deepEqual(cursorAt(moves, { x: 5, y: 5 }, 2500), { x: 100, y: 200 });
  assert.deepEqual(cursorAt(moves, { x: 5, y: 5 }, 9999), { x: 300, y: 200 });
});

test('ripples and press scale follow output click time', () => {
  const clicks = [{ src: 100, out: 1000, x: 10, y: 20 }];
  assert.equal(ripplesAt(clicks, 999).length, 0);
  near(ripplesAt(clicks, 1325, 650)[0].progress, 0.5);
  assert.equal(ripplesAt(clicks, 1650, 650).length, 0);
  near(pressScale(clicks, 1000), 0.82);
  assert.equal(pressScale(clicks, 5000), 1);
});

test('planTiming holds frames when narration is longer and speeds up when allowed', () => {
  const scenes = [
    { id: 'a', start: 500, end: 2500 }, // 2 s of action
    { id: 'b', start: 2500, end: 6500 }, // 4 s of action
    { id: 'c', start: 6500, end: 7500 }, // 1 s of action
  ];
  const plan = planTiming(
    [
      { scene: scenes[0], needMs: 5000, hold: 'end', maxSpeed: 1, leadMs: 300 },
      { scene: scenes[1], needMs: 2000, hold: 'end', maxSpeed: 1.5, leadMs: 300 },
      { scene: scenes[2], needMs: 3000, hold: 400, maxSpeed: 1, leadMs: 300 },
    ],
    3000,
    4000,
  );
  // intro 3000 + a 5000 + b 4000/1.5 + c 3000 + outro 4000
  near(plan.totalMs, 3000 + 5000 + 4000 / 1.5 + 3000 + 4000);
  const [intro, a1, aHold, b1, c1, cHold, c2, outro] = plan.segments;
  assert.equal(intro.kind, 'card');
  assert.deepEqual(a1, { kind: 'play', outStart: 3000, outEnd: 5000, srcStart: 500, srcEnd: 2500, rate: 1 });
  assert.deepEqual(aHold, { kind: 'hold', outStart: 5000, outEnd: 8000, srcAt: 2460 });
  assert.equal(b1.kind === 'play' && b1.rate, 1.5);
  assert.deepEqual(c1, { kind: 'play', outStart: 8000 + 4000 / 1.5, outEnd: 8400 + 4000 / 1.5, srcStart: 6500, srcEnd: 6900, rate: 1 });
  assert.equal(cHold.kind, 'hold');
  assert.equal(c2.kind, 'play');
  assert.equal(outro.kind, 'card');
  // Scenes report output windows and the voice start after the lead.
  assert.deepEqual(plan.scenes.map((s) => s.id), ['a', 'b', 'c']);
  assert.equal(plan.scenes[0].voiceStart, 3300);
  near(plan.scenes[2].outEnd - plan.scenes[2].outStart, 3000);
  // Source ↔ output mapping.
  assert.equal(srcToOut(plan.segments, 500), 3000);
  assert.equal(srcToOut(plan.segments, 1500), 4000);
  near(srcToOut(plan.segments, 4000), 8000 + 1500 / 1.5);
  assert.equal(srcToOut(plan.segments, 100), 3000, 'trimmed lead-in snaps to the first scene');
  assert.equal(outToSrc(plan.segments, 1000), null, 'intro card');
  assert.equal(outToSrc(plan.segments, 4000), 1500);
  assert.equal(outToSrc(plan.segments, 6000), 2460, 'hold frame');
  near(outToSrc(plan.segments, 9000)!, 2500 + 1000 * 1.5);
  // Round trip inside played segments.
  for (const t of [600, 1999, 2600, 6400, 6550]) near(outToSrc(plan.segments, srcToOut(plan.segments, t))!, t, 1e-6);
});

test('planTiming without narration keeps 1× and minMs extends a scene', () => {
  const plan = planTiming([{ scene: { id: 'x', start: 0, end: 1000 }, needMs: 0, hold: 'end', maxSpeed: 2, minMs: 1500, leadMs: 0 }], 0, 0);
  assert.equal(plan.totalMs, 1500);
  assert.equal(plan.segments.length, 2);
  assert.equal(plan.segments[0].kind, 'play');
  assert.equal(plan.segments[1].kind, 'hold');
});
