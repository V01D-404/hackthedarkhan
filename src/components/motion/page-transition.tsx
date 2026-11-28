'use client';

// Signature page transition: the three rays of the mark burst from the bottom-left corner, cover the
// outgoing page, then travel on and leave the incoming page behind them.
// It decorates real Next.js navigation and never delays it: the router starts at the same moment as
// the cover; the reveal waits only for whichever is later — the route commit or the end of the cover.
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RayBurst } from '@/components/signal/signal';

/** Routes rendered by the public layout (the transition never plays into the platform). */
const PUBLIC = new Set(['/', '/about', '/tracks', '/schedule', '/projects', '/faq', '/login', '/register', '/verify', '/forgot', '/reset', '/account']);
const COVER_MS = 500;
const REVEAL_MS = 640;
const STUCK_MS = 1800;

export function PageTransition() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<'idle' | 'cover' | 'reveal'>('idle');
  const s = useRef({ phase: 'idle' as 'idle' | 'cover' | 'reveal', coverAt: 0, timers: [] as number[], first: true });

  const set = useCallback((p: 'idle' | 'cover' | 'reveal') => {
    s.current.phase = p;
    setPhase(p);
  }, []);
  const clear = () => {
    s.current.timers.forEach((id) => window.clearTimeout(id));
    s.current.timers = [];
  };
  const reveal = useCallback(() => {
    clear();
    set('reveal');
    s.current.timers.push(window.setTimeout(() => set('idle'), REVEAL_MS));
  }, [set]);

  // Start the cover on a plain left click on an internal link to another public page.
  useEffect(() => {
    if (!document.documentElement.classList.contains('motion')) return;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || !PUBLIC.has(url.pathname)) return;
      if (s.current.phase === 'cover') return; // rapid repeated clicks: one cover is enough
      clear();
      s.current.coverAt = performance.now();
      set('cover');
      // If the navigation never commits (cancelled, failed), do not leave the page covered.
      s.current.timers.push(window.setTimeout(reveal, STUCK_MS));
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clear();
    };
  }, [set, reveal]);

  // The route committed (also for back/forward, where there is no cover and nothing to wait for).
  useEffect(() => {
    if (s.current.first) {
      s.current.first = false;
      return;
    }
    document.getElementById('main')?.focus({ preventScroll: true });
    if (s.current.phase !== 'cover') return;
    clear();
    const wait = Math.max(0, COVER_MS - (performance.now() - s.current.coverAt));
    s.current.timers.push(window.setTimeout(reveal, wait));
  }, [pathname, reveal]);

  return <RayBurst phase={phase} />;
}
