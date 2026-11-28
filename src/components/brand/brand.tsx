'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { cx } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { ASSETS } from './assets';

export { ASSETS };

/** The orange three-ray mark. `size` is the rendered width in px; height follows the source ratio. */
export function BrandMark({ size = 32, className, priority, decorative = true }: { size?: number; className?: string; priority?: boolean; decorative?: boolean }) {
  const { t } = useLang();
  const h = Math.round((size * ASSETS.mark.h) / ASSETS.mark.w);
  return (
    <Image
      src={ASSETS.mark.src}
      width={size}
      height={h}
      alt={decorative ? '' : t('HACK THE DARKHAN гурван туяат тэмдэг', 'HACK THE DARKHAN three-ray mark')}
      className={cx('shrink-0 select-none', className)}
      priority={priority}
      draggable={false}
    />
  );
}

export function Mascot({ width = 240, className, priority }: { width?: number; className?: string; priority?: boolean }) {
  const { t } = useLang();
  const h = Math.round((width * ASSETS.mascot.h) / ASSETS.mascot.w);
  return (
    <Image
      src={ASSETS.mascot.src}
      width={width}
      height={h}
      alt={t(
        'Улбар шар малгайтай, цэнхэр хэлхээний самбар барьсан тарвага — HACK THE DARKHAN-ий maker дүр',
        'A marmot in an orange cap holding a blue circuit board — the HACK THE DARKHAN maker character',
      )}
      className={cx('h-auto select-none', className)}
      priority={priority}
      draggable={false}
    />
  );
}

/** Lock-up: mark + condensed wordmark (wordmark is live text, not an image). */
export function Wordmark({ size = 'md', className, invert = false }: { size?: 'sm' | 'md'; className?: string; invert?: boolean }) {
  const mark = size === 'sm' ? 26 : 34;
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <BrandMark size={mark} />
      <span className={cx('font-display leading-[0.82] font-extrabold tracking-[0.005em] uppercase', size === 'sm' ? 'text-[15px]' : 'text-[19px]', invert ? 'text-on-dark' : 'text-charcoal')}>
        Hack the
        <br />
        Darkhan
      </span>
    </span>
  );
}

export function ConceptLabel({ children, className }: { children?: ReactNode; className?: string }) {
  const { t } = useLang();
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-xs bg-charcoal/85 px-2 py-1 font-mono text-[10.5px] leading-none font-semibold tracking-[0.08em] text-paper uppercase', className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-orange" />
      {children ?? t('Концепц · mockup', 'Concept · mockup')}
    </span>
  );
}

/** Small poster-like registration cross used as an industrial accent (from the poster series). */
export function Crosshair({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cx('size-8', className)} aria-hidden fill="none" stroke="currentColor" strokeWidth="2.5">
      <circle cx="20" cy="20" r="9" />
      <path d="M20 2v36M2 20h36" />
    </svg>
  );
}

export function EqualsGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 24" className={cx('h-4 w-7', className)} aria-hidden fill="currentColor">
      <rect x="0" y="0" width="40" height="8" rx="2" />
      <rect x="0" y="14" width="40" height="8" rx="2" />
    </svg>
  );
}
