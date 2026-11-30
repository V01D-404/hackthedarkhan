'use client';

// FAQ — the rays separate and frame the headline; below, every question is a numbered row with its
// status in plain sight, and the list can be narrowed to one status.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { COVER, NextPage, PageHero, WIDE } from '@/components/public/page-kit';
import { FAQ, statusTone, type FaqItem } from '@/components/public/sections';
import { SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag } from '@/components/ui/primitives';
import { LIVE } from '@/lib/app-mode';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { useLang } from '@/lib/i18n/lang';

type Status = NonNullable<FaqItem['status']>;
const STATUSES: Status[] = ['decided', 'proposed', 'pending'];
const statusOf = (f: FaqItem): Status => f.status ?? 'pending';

export function FaqContent() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const count = (s: Status) => FAQ.filter((f) => statusOf(f) === s).length;
  const chip = (key: Status | 'all', label: string, n: number) => (
    <li key={key}>
      <button
        type="button"
        aria-pressed={filter === key}
        onClick={() => setFilter(key)}
        className={cx('flex min-h-11 items-baseline gap-2 border px-3.5 py-2 text-sm font-semibold transition-colors', filter === key ? 'border-charcoal bg-charcoal text-paper' : 'border-charcoal bg-transparent hover:bg-paper')}
      >
        {label}
        <span className={cx('font-mono text-xs tabular-nums', filter === key ? 'text-paper/70' : 'text-muted')}>{n}</span>
      </button>
    </li>
  );
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        index="D"
        eyebrow="FAQ"
        title={t('Шууд асуулт. Шударга хариулт.', 'Straight questions. Honest answers.')}
        narrow="lg:max-w-[64%]"
        size="text-[14vw] md:text-[clamp(3rem,min(8.6vw,17svh),8.75rem)]"
        lede={t(
          'Хариулт бүрийн төлвийг тэмдэглэсэн: юу шийдэгдсэн, юу санал, юу одоохондоо хүлээгдэж байгааг ялгаж харуулна.',
          'Every answer is tagged with its status, so you can tell what is decided, what is proposed and what is still pending.',
        )}
        stage={<SignalStage pose="frame" className="pointer-events-none absolute inset-0 md:left-[56%]" />}
      >
        <dl className="grid grid-cols-3 border-y border-charcoal bg-cream/70">
          {STATUSES.map((s, i) => (
            <div key={s} className={cx('px-3 py-4', i > 0 && 'border-l border-charcoal')}>
              <dt className="eyebrow text-muted">{t(statusTone(s).label)}</dt>
              <dd className="font-display mt-1 text-5xl leading-none font-extrabold tabular-nums">{count(s)}</dd>
            </div>
          ))}
        </dl>
      </PageHero>

      <section aria-labelledby="faq-h" className={COVER}>
        <div className={cx(WIDE, 'grid gap-x-8 gap-y-10 py-16 lg:grid-cols-12 lg:py-24')}>
          <div className="lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
            <h2 id="faq-h" className="eyebrow text-muted">
              01 — {t(`${FAQ.length} асуулт`, `${FAQ.length} questions`)}
            </h2>
            <p className="font-display mt-4 text-[clamp(5rem,11vw,10rem)] leading-[0.8] font-extrabold tabular-nums" aria-hidden>
              {String(filter === 'all' ? FAQ.length : count(filter)).padStart(2, '0')}
            </p>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label={t('Төлвөөр шүүх', 'Filter by status')}>
              {chip('all', t('Бүгд', 'All'), FAQ.length)}
              {STATUSES.map((s) => chip(s, t(statusTone(s).label), count(s)))}
            </ul>
          </div>

          <div className="border-t border-charcoal lg:col-span-8">
            {FAQ.map((f, i) => {
              const st = statusTone(f.status);
              return (
                <details key={f.q.en} hidden={filter !== 'all' && statusOf(f) !== filter} className="group border-b border-charcoal">
                  <summary className="grid cursor-pointer grid-cols-[2.25rem_1fr_auto] items-start gap-x-3 py-5 sm:grid-cols-[4rem_1fr_auto] sm:gap-x-4 lg:py-6">
                    <span className="pt-1.5 font-mono text-sm font-semibold text-muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    <span>
                      <span className="font-display block text-[clamp(1.7rem,3.4vw,3rem)] leading-[0.95] font-extrabold uppercase transition-colors group-hover:text-orange-ink">{t(f.q)}</span>
                      <StatusTag tone={st.tone} className="mt-3">
                        {t(st.label)}
                      </StatusTag>
                    </span>
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center border border-charcoal transition-[transform,background-color,color] duration-300 group-open:rotate-45 group-open:bg-charcoal group-open:text-paper">
                      <Plus className="size-5" />
                    </span>
                  </summary>
                  <div className="answer grid grid-cols-[2.25rem_1fr] gap-x-3 pb-7 sm:grid-cols-[4rem_1fr] sm:gap-x-4">
                    <p className="col-start-2 max-w-2xl text-[1.0625rem] leading-8">{t(f.a)}</p>
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </section>

      <NextPage href={entry.href} label={LIVE ? t('Платформ', 'Platform') : 'Demo'} kicker="→" />
    </div>
  );
}
