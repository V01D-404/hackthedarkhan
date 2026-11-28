'use client';

// Shared pieces of the inner public pages (about, tracks, schedule, faq). They continue the language of
// the home page: one sculpture on a fixed canvas, oversized condensed type, hairline rules, honest status.
// A section marked COVER is opaque and lies above the canvas; hero and closing band leave it visible.
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Reveal, Split } from '@/components/motion/reveal';
import { MarkFallback, SignalStage } from '@/components/signal/signal';
import { cx } from '@/components/ui/primitives';
import { SCHEDULE, type ScheduleItem } from '@/lib/demo/config';
import { useLang } from '@/lib/i18n/lang';

export const WIDE = 'mx-auto w-full max-w-[1680px] px-4 md:px-8 xl:px-12';
export const COVER = 'z-over bg-cream';

/** First screen of an inner page: index, one oversized headline, a lede and the page's own stage. */
export function PageHero({ index, eyebrow, title, lede, stage, children, size = 'text-[15vw] md:text-[clamp(3.25rem,min(10vw,19svh),10rem)]', narrow = 'lg:max-w-[70%]' }: { index: string; eyebrow: string; title: string; lede: string; stage: ReactNode; children?: ReactNode; size?: string; narrow?: string }) {
  return (
    <section aria-labelledby="page-title" className="relative overflow-clip border-b border-charcoal">
      <div className={cx(WIDE, 'relative flex min-h-[min(80svh,56rem)] flex-col pt-5 pb-10 lg:pt-7 lg:pb-14')}>
        {stage}
        <Reveal eager as="p" y={0} className="eyebrow z-over flex items-center gap-3 text-muted">
          <span className="text-charcoal">{index}</span>
          <span aria-hidden className="h-px w-8 bg-line-strong" />
          {eyebrow}
        </Reveal>
        <Split as="h1" id="page-title" by="word" lines={[title]} stagger={70} className={cx('display-xl z-over mt-auto block pt-[52vw] leading-[0.82] md:pt-12', size, narrow)} />
        <div className="z-over mt-8 grid gap-8 lg:mt-10 lg:grid-cols-12 lg:items-end">
          <Reveal eager as="p" delay={260} y={0} className="max-w-2xl text-lg leading-8 font-medium lg:col-span-6">
            {lede}
          </Reveal>
          {children ? (
            <Reveal eager delay={380} y={0} className="lg:col-span-5 lg:col-start-8">
              {children}
            </Reveal>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Numbered scene heading: mono index + headline that rises from a mask. */
export function SceneHead({ index, eyebrow, title, id, dark = false, className, size = 'text-[clamp(2.75rem,8vw,7.5rem)]' }: { index: string; eyebrow: string; title: string; id: string; dark?: boolean; className?: string; size?: string }) {
  return (
    <div className={className}>
      <p className={cx('eyebrow', dark ? 'text-on-dark-muted' : 'text-muted')}>
        {index} — {eyebrow}
      </p>
      <Split as="h2" id={id} by="word" lines={[title]} stagger={60} className={cx('display-xl mt-4 block leading-[0.84]', size)} />
    </div>
  );
}

/** Closing band: the rays come back together and point to the next page. */
export function NextPage({ href, label, kicker }: { href: string; label: string; kicker: string }) {
  const { t } = useLang();
  return (
    <section aria-label={t('Дараагийн хуудас', 'Next page')} className="on-dark relative overflow-clip bg-charcoal text-on-dark">
      <div className={cx(WIDE, 'relative flex min-h-[min(76svh,48rem)] flex-col justify-end py-14 lg:py-20')}>
        <SignalStage pose="mark" fallback={<MarkFallback />} className="absolute top-10 right-[4vw] aspect-square w-[46vw] md:top-auto md:right-[5vw] md:bottom-[12%] md:w-[min(24vw,42svh)]" />
        <p className="eyebrow z-over text-on-dark-muted">
          {t('Дараагийн хуудас', 'Next page')} · {kicker}
        </p>
        <Link href={href} className="next-link z-over group mt-4 flex items-end gap-[3vw] border-t border-charcoal-3 pt-6">
          <span className="display-xl text-[clamp(3.5rem,14vw,14rem)] leading-[0.8]">{label}</span>
          <ArrowUpRight aria-hidden className="next-arrow mb-[0.5vw] size-[clamp(2.5rem,7vw,7rem)] shrink-0 text-orange" strokeWidth={1.5} />
        </Link>
      </div>
    </section>
  );
}

// ---------------- The day as a ribbon ----------------
export const KIND_BG: Record<ScheduleItem['kind'], string> = { ops: 'bg-cobalt', build: 'bg-orange', break: 'bg-line-strong', stage: 'bg-charcoal' };
export const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
export const DAY_START = mins('07:30');
export const DAY_END = mins('20:30');
const MILESTONES = ['08:00', '09:00', '12:00', '16:00', '18:30', '20:00'];
/** Minutes until the next item starts (the last one runs to the end of the day). */
export const duration = (i: number) => (i < SCHEDULE.length - 1 ? mins(SCHEDULE[i + 1].time) : DAY_END) - mins(SCHEDULE[i].time);

/** The day as one connected ribbon: every block is as wide as it is long. */
export function DayRibbon() {
  const { t } = useLang();
  return (
    <div className="hidden md:block" aria-hidden>
      <div className="draw-x flex h-5 overflow-hidden rounded-xs border border-charcoal">
        {SCHEDULE.map((it, i) => (
          <span key={it.time} className={cx('h-full border-r border-cream/60 last:border-0', KIND_BG[it.kind])} style={{ width: `${(duration(i) / (DAY_END - DAY_START)) * 100}%` }} />
        ))}
      </div>
      <div className="relative mt-3 h-20">
        {MILESTONES.map((time, i) => {
          const it = SCHEDULE.find((x) => x.time === time);
          if (!it) return null;
          const next = i < MILESTONES.length - 1 ? mins(MILESTONES[i + 1]) : DAY_END;
          return (
            <div key={time} className="absolute top-0 border-l border-charcoal pr-3 pl-2" style={{ left: `${((mins(time) - DAY_START) / (DAY_END - DAY_START)) * 100}%`, width: `${((next - mins(time)) / (DAY_END - DAY_START)) * 100}%` }}>
              <p className="font-display text-2xl leading-none font-extrabold tabular-nums">{time}</p>
              <p className="mt-1 text-xs leading-4 font-semibold text-muted">{t(it.title)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
