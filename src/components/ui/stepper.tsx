'use client';

import { Check } from 'lucide-react';
import { useLang } from '@/lib/i18n/lang';
import { cx } from './primitives';

/** Continuity + Closure: done / current / upcoming steps on one connected line. */
export function Stepper({ steps, current, orientation = 'responsive', onSelect }: { steps: string[]; current: number; orientation?: 'responsive' | 'horizontal'; onSelect?: (i: number) => void }) {
  const { t } = useLang();
  const vertical = orientation === 'responsive';
  return (
    <ol className={cx('flex', vertical ? 'flex-row lg:flex-col' : 'flex-row')} aria-label={t('Алхмууд', 'Steps')}>
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'upcoming';
        const clickable = onSelect && i < current;
        const inner = (
          <>
            <span
              className={cx(
                'relative z-10 grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors duration-200',
                state === 'done' && 'bg-charcoal text-paper',
                state === 'current' && 'bg-orange text-charcoal',
                state === 'upcoming' && 'border border-line-strong bg-paper text-muted',
              )}
            >
              {state === 'done' ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={cx('relative z-10 bg-paper pr-2 text-sm leading-5', vertical ? 'hidden lg:block' : 'hidden xl:block', state === 'upcoming' ? 'text-muted' : 'font-semibold')}>
              {label}
              <span className="sr-only">{state === 'done' ? t(' (дууссан)', ' (done)') : state === 'current' ? t(' (одоогийн алхам)', ' (current step)') : ''}</span>
            </span>
          </>
        );
        return (
          <li key={label} className={cx('relative flex flex-1', vertical ? 'lg:flex-none lg:pb-7 last:lg:pb-0' : '')} aria-current={state === 'current' ? 'step' : undefined}>
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cx(
                  'absolute top-[17.5px] left-9 h-px w-[calc(100%-36px)]',
                  vertical && 'lg:top-9 lg:left-[17.5px] lg:h-[calc(100%-36px)] lg:w-px',
                  i < current ? 'bg-charcoal' : 'bg-line-strong',
                )}
              />
            )}
            {clickable ? (
              <button type="button" onClick={() => onSelect!(i)} className="flex items-center gap-3 rounded-sm text-left" aria-label={t(`${i + 1}. ${label} руу буцах`, `Back to ${i + 1}. ${label}`)}>
                {inner}
              </button>
            ) : (
              <div className="flex items-center gap-3">{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
