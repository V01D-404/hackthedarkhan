// Geometry of one ray of the HACK THE DARKHAN mark, shared by the WebGL sculpture and the SVG/CSS
// brand shapes (menu, page transitions). A ray is a teardrop: pointed at the fan origin, widest at
// about three quarters of its length, round at the far end. Plain module (no 'use client').

/** Half-width of a unit-length ray at t ∈ [0,1] from the tip; the maximum is `half`. */
export function petalRadius(t: number, half = 0.18): number {
  const a = 1.35;
  const peak = Math.pow(a / (a + 0.5), a) * Math.sqrt(1 - a / (a + 0.5));
  const c = Math.min(1, Math.max(0, t));
  return (half * Math.pow(c, a) * Math.sqrt(1 - c)) / peak;
}

/** Sample positions along the ray, denser at the tip and at the round end. */
export function petalSamples(n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / n));
}

/** Angles of the three rays above the horizontal, in degrees, measured from the supplied mark. */
export const RAY_ANGLES = [73, 43, 15] as const;

/** SVG path of a ray: tip at (0,0), pointing along +x, `len` long. */
export function petalPath(len = 100, half = 0.18, n = 40): string {
  const ts = petalSamples(n);
  const top = ts.map((t) => `${(t * len).toFixed(2)} ${(-petalRadius(t, half) * len).toFixed(2)}`);
  const bottom = ts
    .slice(0, -1)
    .reverse()
    .map((t) => `${(t * len).toFixed(2)} ${(petalRadius(t, half) * len).toFixed(2)}`);
  return `M${top.join('L')}L${bottom.join('L')}Z`;
}
