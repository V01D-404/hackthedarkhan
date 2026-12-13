'use client';

// One role tutorial. `?step=N` switches to the recording mode: one step at a time, large, with
// previous/next controls (buttons and ← → keys). Without the query every step is listed.
import { LessonFilm } from './lesson-film';
import { SoundSwitch, sound } from '@/components/motion/sound';
import { ArrowLeft, ArrowRight, ListOrdered, Play } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect } from 'react';
import { cx, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { parseStep, tutorialBySlug, TUTORIALS, type Tutorial, type TutorialStep } from './content';
import { ClosedNotice, ExamplePanel, StaffNotice, TUT_WIDE, UiLabel } from './parts';

const pad = (n: number) => String(n).padStart(2, '0');

export function TutorialPage({ slug }: { slug: string }) {
  const tutorial = tutorialBySlug(slug);
  if (!tutorial) return null;
  return (
    // The prerendered HTML is the full list; the query is read on the client.
    <Suspense fallback={<TutorialLayout tutorial={tutorial} step={null} />}>
      <RoutedTutorial tutorial={tutorial} />
    </Suspense>
  );
}

function RoutedTutorial({ tutorial }: { tutorial: Tutorial }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const total = tutorial.steps.length;
  const step = parseStep(params.get('step'), total);
  const go = useCallback(
    (n: number | null) => {
      sound(n && n > (step ?? 0) ? 'next' : 'back');
      router.replace(n == null ? pathname : `${pathname}?step=${n}`, { scroll: false });
    },
    [pathname, router, step],
  );

  // Move focus to the shown step so keyboard and screen-reader users follow the change.
  useEffect(() => {
    if (step == null) return;
    const el = document.getElementById(`step-${step}`);
    el?.focus({ preventScroll: true });
    (document.getElementById('step-toolbar') ?? el)?.scrollIntoView({ block: 'start' });
  }, [step]);

  useEffect(() => {
    if (step == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'ArrowRight' && step < total) go(step + 1);
      else if (e.key === 'ArrowLeft' && step > 1) go(step - 1);
      else if (e.key === 'Escape') go(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, step, total]);

  return <TutorialLayout tutorial={tutorial} step={step} go={go} />;
}

function TutorialLayout({ tutorial: tu, step, go }: { tutorial: Tutorial; step: number | null; go?: (n: number | null) => void }) {
  const { t } = useLang();
  const at = TUTORIALS.findIndex((x) => x.slug === tu.slug);
  const prev = TUTORIALS[at - 1];
  const next = TUTORIALS[at + 1];
  const total = tu.steps.length;
  const shown = step == null ? tu.steps.map((s, i) => [s, i + 1] as const) : [[tu.steps[step - 1], step] as const];

  return (
    <div className="bg-cream">
      <section aria-labelledby="page-title" className="border-b border-charcoal">
        <div className={cx(TUT_WIDE, 'pt-8 pb-10 lg:pt-12 lg:pb-14')}>
          <nav aria-label={t('Замын заалт', 'Breadcrumb')}>
            <ol className="eyebrow flex flex-wrap items-center gap-2 text-muted">
              <li>
                <Link href="/tutorials" className="inline-flex min-h-11 items-center text-charcoal underline underline-offset-4 hover:text-orange-ink">
                  {t('Заавар', 'Tutorials')}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page">{tu.index}</li>
            </ol>
          </nav>
          <h1 id="page-title" className="display-xl mt-4 text-[clamp(2.75rem,10vw,7.5rem)] break-words">
            {t(tu.title)}
          </h1>
          <p className="mt-6 max-w-3xl text-lg leading-8 font-medium lg:text-xl lg:leading-9">{t(tu.short)}</p>
          <p className="mt-5 flex flex-wrap gap-2">
            <StatusTag tone="pending">{t('Бүртгэл хаалттай', 'Registration closed')}</StatusTag>
            <StatusTag tone={tu.staff ? 'info' : 'live'}>{tu.staff ? t('Ажилтны заавар', 'Staff guide') : t('Нийтийн заавар', 'Public guide')}</StatusTag>
            <StatusTag tone="neutral">
              {total} {t('алхам', 'steps')}
            </StatusTag>
          </p>
        </div>
      </section>

      <ClosedNotice />
      {step == null && <LessonFilm tutorial={tu} />}

      <div className={cx(TUT_WIDE, 'grid gap-10 py-12 lg:grid-cols-12 lg:gap-12 lg:py-16')}>
        <aside className="space-y-8 lg:col-span-4 lg:self-start" aria-label={t('Товч мэдээлэл', 'Summary')}>
          {tu.staff && <StaffNotice />}
          <section aria-labelledby="who-h">
            <h2 id="who-h" className="eyebrow text-muted">
              {t('Хэнд зориулсан', 'Who it is for')}
            </h2>
            <p className="mt-3 text-lg leading-8">{t(tu.audience)}</p>
          </section>
          <section aria-labelledby="pre-h">
            <h2 id="pre-h" className="eyebrow text-muted">
              {t('Урьдчилсан нөхцөл', 'Before you start')}
            </h2>
            <ul className="mt-3 space-y-3 border-t border-charcoal pt-3">
              {tu.prerequisites.map((p) => (
                <li key={p.mn} className="grid grid-cols-[1.25rem_1fr] gap-2 text-base leading-7">
                  <span aria-hidden className="mt-2.5 size-2 bg-orange" />
                  <span>{t(p)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="start-h">
            <h2 id="start-h" className="eyebrow text-muted">
              {t('Эхлэх хаяг', 'Where it starts')}
            </h2>
            <p className="mt-3">
              <code className="rounded-sm bg-charcoal px-2 py-1 font-mono text-sm break-all text-on-dark">{tu.start}</code>
            </p>
          </section>
        </aside>

        <section aria-labelledby="steps-h" className="min-w-0 lg:col-span-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-charcoal pb-4">
            <h2 id="steps-h" className="font-display text-4xl leading-none font-extrabold uppercase lg:text-5xl">
              {t('Алхамууд', 'Steps')}
            </h2>
            {go && step == null && (
              <button type="button" onClick={() => go(1)} className="btn btn-outline">
                <Play aria-hidden className="size-4" /> {t('Алхамаар үзэх', 'Step-by-step mode')}
              </button>
            )}
          </div>

          {go && step != null && (
            <div id="step-toolbar" className="mt-4 scroll-mt-32 border border-charcoal bg-paper p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-2xl leading-none font-extrabold tabular-nums" aria-live="polite">
                  {t('Алхам', 'Step')} {step} / {total}
                </p>
                <SoundSwitch label={t('Дуу', 'Sound')} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-outline btn-sm" disabled={step <= 1} onClick={() => go(step - 1)}>
                    <ArrowLeft aria-hidden className="size-4" /> {t('Өмнөх алхам', 'Previous step')}
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={step >= total} onClick={() => go(step + 1)}>
                    {t('Дараах алхам', 'Next step')} <ArrowRight aria-hidden className="size-4" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(null)}>
                    <ListOrdered aria-hidden className="size-4" /> {t('Бүх алхам', 'All steps')}
                  </button>
                </div>
              </div>
              <div aria-hidden className="mt-3 flex h-2 gap-1">
                {tu.steps.map((_, i) => (
                  <span key={i} className={cx('h-full flex-1', i < step ? 'bg-orange' : 'bg-line')} />
                ))}
              </div>
              <p className="mt-2 hidden text-xs text-muted lg:block">{t('Гарын ← → товчоор шилжинэ, Esc — бүх алхам.', 'Use ← → to move, Esc for all steps.')}</p>
            </div>
          )}

          <ol className="mt-2" aria-label={t('Алхамууд', 'Steps')}>
            {shown.map(([s, n]) => (
              <StepItem key={n} step={s} n={n} focused={step === n} onSolo={go && step == null ? () => go(n) : undefined} />
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="pit-h" className="border-y border-charcoal bg-paper">
        <div className={cx(TUT_WIDE, 'py-12 lg:py-16')}>
          <h2 id="pit-h" className="font-display text-4xl leading-none font-extrabold uppercase lg:text-5xl">
            {t('Юу буруу болж болох вэ?', 'What can go wrong')}
          </h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {tu.pitfalls.map((p) => (
              <li key={p.title.mn} className="border border-charcoal bg-cream p-5">
                <h3 className="text-xl leading-7 font-bold">{t(p.title)}</h3>
                <p className="mt-2 text-base leading-7">{t(p.body)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="ex-h">
        <div className={cx(TUT_WIDE, 'grid gap-8 py-12 lg:grid-cols-12 lg:gap-12 lg:py-16')}>
          <div className="lg:col-span-4">
            <h2 id="ex-h" className="font-display text-4xl leading-none font-extrabold uppercase lg:text-5xl">
              {t('Дэлгэцийн жишээ', 'Screen example')}
            </h2>
            <p className="mt-4 text-base leading-7">
              {t(
                'Бичлэг хийхэд зориулсан загвар карт. Бүх нэр, дугаар зохиомол; бодит хүүхэд, сургууль, оноо биш. Товчнууд дарагдахгүй.',
                'A mock card for recordings. Every name and number is synthetic — no real child, school or score. Buttons are not clickable.',
              )}
            </p>
          </div>
          <div className="min-w-0 lg:col-span-8">
            <ExamplePanel example={tu.example} />
          </div>
        </div>
      </section>

      <nav aria-label={t('Бусад заавар', 'Other tutorials')} className="on-dark bg-charcoal text-on-dark">
        <div className={cx(TUT_WIDE, 'grid gap-4 py-10 sm:grid-cols-3 sm:items-center')}>
          <div>
            {prev && (
              <Link href={`/tutorials/${prev.slug}`} className="group inline-flex min-h-11 items-center gap-2 hover:text-orange">
                <ArrowLeft aria-hidden className="size-5 shrink-0" />
                <span>
                  <span className="eyebrow block text-on-dark-muted">{prev.index}</span>
                  <span className="font-semibold">{t(prev.title)}</span>
                </span>
              </Link>
            )}
          </div>
          <div className="sm:text-center">
            <Link href="/tutorials" className="btn btn-outline">
              {t('Бүх заавар', 'All tutorials')}
            </Link>
          </div>
          <div className="sm:text-right">
            {next && (
              <Link href={`/tutorials/${next.slug}`} className="group inline-flex min-h-11 items-center gap-2 hover:text-orange sm:justify-end">
                <span>
                  <span className="eyebrow block text-on-dark-muted">{next.index}</span>
                  <span className="font-semibold">{t(next.title)}</span>
                </span>
                <ArrowRight aria-hidden className="size-5 shrink-0" />
              </Link>
            )}
          </div>
        </div>
      </nav>
    </div>
  );
}

function StepItem({ step: s, n, focused, onSolo }: { step: TutorialStep; n: number; focused: boolean; onSolo?: () => void }) {
  const { t } = useLang();
  return (
    <li
      id={`step-${n}`}
      tabIndex={-1}
      aria-current={focused ? 'step' : undefined}
      className={cx('scroll-mt-40 border-b border-charcoal py-8 outline-none', focused && 'tutorial-frame mt-4 border-2 border-charcoal bg-paper px-4 sm:px-6')}
    >
      <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-5">
        <span aria-hidden className={cx('font-display leading-none font-extrabold tabular-nums', focused ? 'text-[clamp(3rem,7vw,5.5rem)] text-orange-ink' : 'text-[clamp(2.5rem,5vw,4.5rem)]')}>
          {pad(n)}
        </span>
        <div className="min-w-0">
          <h3 className={cx('font-display leading-[1.02] font-extrabold', focused ? 'text-[clamp(2rem,4.5vw,3.5rem)]' : 'text-[clamp(1.75rem,3.2vw,2.6rem)]')}>
            <span className="sr-only">
              {t('Алхам', 'Step')} {n}.{' '}
            </span>
            {t(s.title)}
          </h3>
          <p className="mt-2 font-mono text-sm break-words text-muted">{t(s.where)}</p>
          <p className={cx('mt-4 leading-8', focused ? 'text-xl lg:text-2xl lg:leading-10' : 'text-lg')}>{t(s.body)}</p>

          {s.labels.length > 0 && (
            <div className="mt-5">
              <p className="eyebrow text-muted">{t('Дэлгэц дээрх нэр', 'On-screen labels')}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {s.labels.map((label) => (
                  <li key={label} className="max-w-full">
                    <UiLabel>{label}</UiLabel>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {s.code && s.code.length > 0 && (
            <ul className="mt-5 space-y-2">
              {s.code.map((c) => (
                <li key={c}>
                  <code className="inline-block max-w-full rounded-sm bg-charcoal px-2.5 py-1.5 font-mono text-sm break-all text-on-dark">{c}</code>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 border-l-4 border-cobalt bg-cobalt-soft px-4 py-3">
            <p className="eyebrow text-cobalt-ink">{t('Юу харагдах вэ', 'What you should see')}</p>
            <p className="mt-1 text-base leading-7 font-medium">{t(s.expect)}</p>
          </div>

          {onSolo && (
            <button type="button" onClick={onSolo} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-orange-ink">
              {t('Энэ алхмаас бичлэг эхлэх', 'Record from this step')}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
