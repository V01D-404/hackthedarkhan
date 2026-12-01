'use client';

// React side of THE FIRST SIGNAL: the persistent canvas, the DOM "stages" the sculpture travels
// between, and the SVG/CSS versions of the same three rays (static fallbacks, menu, transitions).
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { BrandMark } from '@/components/brand/brand';
import { Reveal } from '@/components/motion/reveal';
import { cx } from '@/components/ui/primitives';
import { signalBus } from './bus';
import { petalPath } from './petal';

/** One fixed WebGL canvas for the whole page. Loads three.js lazily; never blocks content. */
export function SignalCanvas({ anchored = false }: { anchored?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains('motion')) return; // reduced motion: static fallbacks stay
    let engine: { dispose: () => void } | null = null;
    let dead = false;
    const wasOpened = signalBus.opened;
    import('./engine')
      .then(({ SignalEngine }) => {
        if (dead || !ref.current) return;
        engine = new SignalEngine(ref.current, anchored);
      })
      .catch(() => root.classList.add('signal-off'));
    return () => {
      dead = true;
      if (!engine) signalBus.opened = wasOpened;
      engine?.dispose();
    };
  }, [anchored]);
  return <canvas ref={ref} aria-hidden className="signal-canvas" />;
}

/** A place on the page where the sculpture rests in a given pose. `fallback` is the still version. */
export function SignalStage({ pose, className, fallback, children }: { pose: 'mark' | 'frame' | 'row' | 'peek' | 'path'; className?: string; fallback?: ReactNode; children?: ReactNode }) {
  return (
    <div data-signal={pose} className={className}>
      {fallback ? <div className="signal-fallback size-full">{fallback}</div> : null}
      {children}
    </div>
  );
}

/** The supplied mark, unaltered, as the still version of the sculpture. */
export function MarkFallback() {
  return <BrandMark size={640} className="size-full object-contain" priority />;
}

export const PETAL_D = petalPath(100);

/** Three flat rays in a row (still version of the track exhibition). */
export function RowFallback({ active, colors }: { active: number; colors: string[] }) {
  return (
    <svg viewBox="-60 -8 120 116" className="size-full" aria-hidden>
      {colors.map((c, i) => (
        <path key={c} d={PETAL_D} fill={c} opacity={i === active ? 1 : 0.55} transform={`translate(${(i - 1) * 36} 104) rotate(${-90 - (1 - i) * 7}) scale(${i === active ? 1 : 0.82})`} />
      ))}
    </svg>
  );
}

/**
 * Headline line whose letters converge into place while a mask opens (assembly, not a slide-up).
 * Decorative copy of the text: the heading itself carries the accessible name.
 */
export function Converge({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const chars = Array.from(text);
  const mid = (chars.length - 1) / 2;
  return (
    <span aria-hidden className={cx('conv', className)} style={{ '--conv-delay': `${delay}ms` } as CSSProperties}>
      {chars.map((c, i) =>
        c === ' ' ? (
          <span key={i} className="conv-sp">
            {' '}
          </span>
        ) : (
          <span key={i} className="conv-c" style={{ '--o': i - mid } as CSSProperties}>
            {c}
          </span>
        ),
      )}
    </span>
  );
}

export type MiniPose = { x: number; y: number; r: number; s: number }[];

/** Small SVG sculpture: the same three rays, re-posed with CSS transitions (menu preview). */
export function MiniSculpture({ pose, className }: { pose: MiniPose; className?: string }) {
  return (
    <svg viewBox="-60 -60 120 120" className={className} aria-hidden>
      {pose.map((p, i) => (
        <g key={i} className="mini-ray" style={{ transform: `translate(${p.x}px, ${p.y}px) rotate(${p.r}deg) scale(${p.s})`, '--i': i } as CSSProperties}>
          <path d={PETAL_D} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Three rays that burst from a corner until they cover the screen. One primitive for the menu
 * surface and for page transitions. phase: idle → cover → (hold) → reveal.
 */
export function RayBurst({ phase, origin = 'bl', className }: { phase: 'idle' | 'cover' | 'reveal'; origin?: 'bl' | 'tr'; className?: string }) {
  return (
    <div aria-hidden data-phase={phase} data-origin={origin} className={cx('burst', className)}>
      <span className="burst-fill" />
      {[73, 43, 15].map((a, i) => (
        <svg key={a} viewBox="0 -18 100 36" preserveAspectRatio="none" className="burst-ray" style={{ '--a': `${-a}deg`, '--i': i } as CSSProperties}>
          <path d={PETAL_D} fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}

/** The assembled mark as a mini pose (same angles as the supplied mark). */
export const MARK_POSE: MiniPose = [
  { x: -27, y: 27, r: -73, s: 0.62 },
  { x: -27, y: 27, r: -43, s: 0.62 },
  { x: -27, y: 27, r: -15, s: 0.62 },
];

/** The mark assembling itself from three rays when it scrolls into view (CSS only: `.assemble`). */
export function AssembleMark({ className }: { className?: string }) {
  return (
    <Reveal y={0} className={cx('assemble', className)}>
      <MiniSculpture pose={MARK_POSE} className="size-full text-orange" />
    </Reveal>
  );
}
