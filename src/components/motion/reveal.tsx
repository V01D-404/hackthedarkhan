'use client';

// Motion primitives. All of them are thin: they toggle a data attribute or a CSS variable and let
// motion.css do the animating (opacity / transform / clip-path only). Nothing here blocks input,
// hijacks scrolling, or hides content when JavaScript or motion is unavailable.
import { usePathname } from 'next/navigation';
import { Children, createElement, useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { cx } from '@/components/ui/primitives';

/** Marks the element with data-in the first time it scrolls into view. */
function useInView<T extends Element>(margin = '0px 0px -12% 0px', watchParent = false) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      el.setAttribute('data-in', '');
      return;
    }
    // A target that is fully clipped by its own clip-path never intersects, so masks watch their parent.
    const watched = (watchParent && el.parentElement) || el;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.setAttribute('data-in', '');
            io.disconnect();
          }
        }
      },
      { rootMargin: margin, threshold: 0.01 },
    );
    io.observe(watched);
    return () => io.disconnect();
  }, [margin, watchParent]);
  return ref;
}

type Common = { children?: ReactNode; className?: string; delay?: number; as?: ElementType; id?: string; style?: CSSProperties } & Record<`aria-${string}`, string | undefined>;

/** Fade + rise when scrolled into view. `stagger` animates direct children one after another. */
export function Reveal({ children, className, delay = 0, as = 'div', stagger = false, y, style, eager = false, ...rest }: Common & { stagger?: boolean; y?: number; eager?: boolean }) {
  // eager: reveal as soon as any part is on screen (first-screen content must not wait for a scroll)
  const ref = useInView<HTMLElement>(eager ? '0px' : undefined);
  const kids = stagger ? Children.map(children, (c, i) => (c == null || typeof c !== 'object' || !('props' in c) ? c : createElement(c.type as ElementType, { ...(c.props as object), key: c.key ?? i, style: { ...((c.props as { style?: CSSProperties }).style ?? {}), '--i': i } as CSSProperties }))) : children;
  return createElement(
    as,
    { ref, className: cx('reveal', className), 'data-stagger': stagger ? '' : undefined, style: { ...style, '--reveal-delay': `${delay}ms`, ...(y !== undefined ? { '--reveal-y': `${y}px` } : {}) } as CSSProperties, ...rest },
    kids,
  );
}

/**
 * Headline that rises line by line (or word by word) from behind a mask.
 * The full text stays available to assistive tech through aria-label; the animated spans are hidden from it.
 */
export function Split({ lines, by = 'line', className, delay = 0, stagger = 90, as = 'span', label, id }: { lines: string[]; by?: 'line' | 'word'; className?: string; delay?: number; stagger?: number; as?: ElementType; label?: string; id?: string }) {
  const ref = useInView<HTMLElement>('0px');
  let i = 0;
  return createElement(
    as,
    { ref, id, className: cx('split', className), 'aria-label': label ?? lines.join(' '), style: { '--split-delay': `${delay}ms`, '--split-stagger': `${stagger}ms` } as CSSProperties },
    lines.map((line, li) =>
      by === 'line' ? (
        <span key={li} aria-hidden className="split-line">
          <span className="split-inner" style={{ '--i': i++ } as CSSProperties}>
            {line}
          </span>
        </span>
      ) : (
        <span key={li} aria-hidden className="block">
          {line.split(' ').map((w, wi) => (
            <span key={wi} className="split-word">
              <span className="split-inner" style={{ '--i': i++ } as CSSProperties}>
                {w}
              </span>
              {' '}
            </span>
          ))}
        </span>
      ),
    ),
  );
}

/** Image/figure wrapper that wipes open and settles (clip-path + scale). */
export function Wipe({ children, className, delay = 0, as = 'div' }: Common) {
  const ref = useInView<HTMLElement>('0px 0px -12% 0px', true);
  return createElement(as, { ref, className: cx('wipe', className), style: { '--reveal-delay': `${delay}ms` } as CSSProperties }, children);
}

/** Endless ticker. The content is duplicated once for a seamless loop; the copy is hidden from assistive tech. */
export function Marquee({ children, className, seconds = 38 }: { children: ReactNode; className?: string; seconds?: number }) {
  return (
    <div className={cx('marquee', className)}>
      <div className="marquee-track" style={{ '--marquee-dur': `${seconds}s` } as CSSProperties}>
        <div className="flex shrink-0 items-center">{children}</div>
        <div className="flex shrink-0 items-center" aria-hidden>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Sets --px / --py (−1…1) on its box from the pointer, for `.depth` layers. Fine pointers only; rAF-throttled. */
export function PointerParallax({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        el.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
    };
    const onLeave = () => {
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Thin orange line that sweeps across the top on every route change (feedback, not a blocker). */
export function RouteBar() {
  const pathname = usePathname();
  const [run, setRun] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Restart the CSS animation for the new path (purely presentational state).
     
    setRun(pathname);
  }, [pathname]);
  return <span key={run ?? 'idle'} aria-hidden className="route-bar" data-run={run ? '' : undefined} />;
}

/** Wraps page content so it eases in after navigation; keyed by path so it replays per page. */
export function PageEnter({ children, className }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className={cx('page-enter', className)}>
      {children}
    </div>
  );
}
