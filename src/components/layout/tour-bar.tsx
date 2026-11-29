'use client';

import { ArrowLeft, ArrowRight, Flag, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { TOUR_STEPS } from '@/lib/demo/config';
import { useDemo } from '@/lib/demo/store';
import { setTour } from '@/lib/demo/transitions';
import { cx } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';

/** Guided 5-minute tour. Continuity: a single numbered rail that always shows where you are. */
export function TourBar() {
  const { state, run, hydrated } = useDemo();
  const { t } = useLang();
  const pathname = usePathname();
  const router = useRouter();
  if (!hydrated || !state.tour.active) return null;
  // The current tour step follows the page: deep links and side-nav navigation keep the rail honest.
  const routeStep = TOUR_STEPS.findIndex((t) => t.href === pathname);
  const i = routeStep >= 0 ? routeStep : state.tour.step;
  const step = TOUR_STEPS[i];
  const onStep = pathname === step.href;
  const go = (n: number) => {
    run((s) => setTour(s, true, n));
    router.push(TOUR_STEPS[n].href);
  };

  return (
    <div className="guided-tour-bar on-dark fixed inset-x-0 bottom-0 z-50 border-t-2 border-orange bg-charcoal text-on-dark shadow-[0_-12px_32px_-16px_rgb(0_0_0/0.5)]" role="region" aria-label={t('Demo аялал', 'Demo tour')}>
      <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-2.5 md:flex-row md:items-center md:gap-6 md:px-8 md:py-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="font-display mt-0.5 shrink-0 text-2xl leading-none font-extrabold text-orange tabular-nums">
            {i + 1}/{TOUR_STEPS.length}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold">
              {t(step.title)} <span className="font-normal text-on-dark-muted">· {t(step.role)}</span>
            </p>
            <p className="hidden text-[13px] leading-5 text-on-dark-muted sm:block">
              {onStep ? t(step.instruction) : <>{t('Энэ алхмын хуудас', 'Page for this step')}: <Link className="underline underline-offset-2" href={step.href}>{step.href}</Link></>}
            </p>
          </div>
        </div>
        <ol className="hidden items-center gap-1 lg:flex" aria-label={t('Аяллын алхмууд', 'Tour steps')}>
          {TOUR_STEPS.map((s, n) => (
            <li key={s.href}>
              <button
                type="button"
                onClick={() => go(n)}
                aria-current={n === i ? 'step' : undefined}
                aria-label={`${n + 1}. ${t(s.title)}`}
                className={cx('grid size-8 place-items-center rounded-xs font-mono text-xs font-semibold', n === i ? 'bg-orange text-charcoal' : n < i ? 'bg-charcoal-3 text-on-dark' : 'border border-charcoal-3 text-on-dark-muted hover:border-on-dark-muted')}
              >
                {n + 1}
              </button>
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-sm btn-outline" onClick={() => go(i - 1)} disabled={i === 0}>
            <ArrowLeft className="size-4" aria-hidden /> {t('Өмнөх', 'Back')}
          </button>
          {i < TOUR_STEPS.length - 1 ? (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => go(i + 1)}>
              {t(TOUR_STEPS[i + 1].title)} <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => { run((s) => setTour(s, false, 0)); router.push('/demo'); }}>
              <Flag className="size-4" aria-hidden /> {t('Дуусгах', 'Finish')}
            </button>
          )}
          <button type="button" className="grid size-11 place-items-center rounded-sm text-on-dark-muted hover:text-on-dark" onClick={() => run((s) => setTour(s, false, i))} aria-label={t('Аяллыг хаах', 'Close tour')}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Spacer so the fixed tour bar never covers page content. */
export function TourSpacer() {
  const { state, hydrated } = useDemo();
  return hydrated && state.tour.active ? <div aria-hidden className="h-32 md:h-24" /> : null;
}
