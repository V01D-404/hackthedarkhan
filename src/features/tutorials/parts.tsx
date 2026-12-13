'use client';

// Building blocks of the tutorial pages. Static by design: no motion inside step content, so screen
// recordings stay clean and reduced-motion users see exactly the same thing.
import { Lock, ShieldCheck } from 'lucide-react';
import { cx, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { CLOSED_NOTICE, EXAMPLE_LABEL, STAFF_NOTICE, type ExampleTone, type TutorialExample } from './content';

export const TUT_WIDE = 'mx-auto w-full max-w-[1440px] px-4 md:px-8 xl:px-12';

/** Registration is closed: said plainly, with no call to action. */
export function ClosedNotice({ className }: { className?: string }) {
  const { t } = useLang();
  return (
    <div role="note" aria-label={t(CLOSED_NOTICE.title)} className={cx('border-y border-charcoal bg-paper', className)}>
      <div className={cx(TUT_WIDE, 'flex gap-4 py-5 lg:py-6')}>
        <Lock aria-hidden className="mt-1 size-6 shrink-0 text-orange-ink" />
        <div className="border-l-4 border-orange pl-4">
          <p className="font-display text-2xl leading-tight font-extrabold uppercase lg:text-3xl">{t(CLOSED_NOTICE.title)}</p>
          <p className="mt-1 max-w-4xl text-base leading-7 lg:text-lg lg:leading-8">{t(CLOSED_NOTICE.body)}</p>
        </div>
      </div>
    </div>
  );
}

export function StaffNotice() {
  const { t } = useLang();
  return (
    <div role="note" className="flex gap-3 border border-cobalt/40 bg-cobalt-soft p-4 text-cobalt-ink">
      <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
      <p className="text-base leading-7 font-medium">{t(STAFF_NOTICE)}</p>
    </div>
  );
}

/** A label exactly as it appears on screen. */
export function UiLabel({ children }: { children: string }) {
  return <span className="inline-flex max-w-full items-center rounded-sm border border-charcoal bg-paper px-2.5 py-1 text-[0.9375rem] leading-6 font-semibold break-words">«{children}»</span>;
}

const toneBorder: Record<ExampleTone, string> = {
  pending: 'border-warning',
  success: 'border-success',
  warning: 'border-warning',
  info: 'border-cobalt',
  neutral: 'border-orange',
};

/** A mock UI card in the visual language of the V2 portal, filled only with synthetic data. */
export function ExamplePanel({ example }: { example: TutorialExample }) {
  const { t } = useLang();
  return (
    <figure className="m-0 border-2 border-dashed border-charcoal bg-cream p-3 sm:p-4">
      <figcaption className="mb-3 flex flex-wrap items-center gap-2">
        <StatusTag tone="demo">{t(EXAMPLE_LABEL)}</StatusTag>
      </figcaption>
      <div className="overflow-hidden rounded-md border border-charcoal bg-paper shadow-[4px_4px_0_var(--color-charcoal)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-charcoal px-4 py-3">
          <span className="font-display text-lg font-black">
            HACK THE DARKHAN <span className="text-orange">2027</span>
          </span>
          <span className="rounded-sm bg-charcoal px-2 py-1 text-sm font-bold text-paper">{example.space}</span>
        </div>
        <div className="px-4 py-5 sm:px-6">
          <p className="font-display text-3xl leading-none font-extrabold sm:text-4xl">{example.heading}</p>
          {example.status && (
            <p className={cx('mt-4 border-l-4 bg-cream px-4 py-3 text-lg font-bold break-words', toneBorder[example.status.tone])}>{example.status.text}</p>
          )}
          {example.rows.length > 0 && (
            <dl className="mt-4 divide-y divide-line-strong border-y border-line-strong">
              {example.rows.map((r) => (
                <div key={r.label.mn} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-4">
                  <dt className="text-sm font-semibold text-muted">{t(r.label)}</dt>
                  <dd className="text-base font-semibold break-words">{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {example.code && (
            <pre className="mt-4 overflow-x-auto rounded-sm bg-charcoal p-4 font-mono text-sm leading-6 text-on-dark">
              <code>{example.code}</code>
            </pre>
          )}
          {example.actions && example.actions.length > 0 && (
            <p className="mt-4 flex flex-wrap gap-2">
              {example.actions.map((a, i) => (
                <span key={a} className={cx('inline-flex min-h-11 items-center rounded-lg border border-charcoal px-4 py-2 font-bold', i === 0 ? 'bg-orange text-charcoal' : 'bg-transparent')}>
                  {a}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      {example.note && <p className="mt-3 text-sm leading-6 font-medium text-muted">{t(example.note)}</p>}
    </figure>
  );
}
