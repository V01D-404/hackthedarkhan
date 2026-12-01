'use client';

// Shared pieces of the inner public pages (about, tracks, schedule, faq). They continue the language of
// the home page: one sculpture on a fixed canvas, oversized condensed type, hairline rules, honest status.
// A section marked COVER is opaque and lies above the canvas; hero and closing band leave it visible.
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Reveal, Split } from '@/components/motion/reveal';
import { AssembleMark } from '@/components/signal/signal';
import { cx } from '@/components/ui/primitives';
import { SCHEDULE, type ScheduleItem } from '@/lib/demo/config';
import { useLang } from '@/lib/i18n/lang';

export const WIDE = 'wrap';
export const COVER = 'z-over bg-cream';

/** First screen of an inner page: one clear headline, a short lede and the page's own pose of the mark. */
export function PageHero({ title, lede, stage, children }: { index?: string; eyebrow?: string; title: string; lede: string; stage?: ReactNode; children?: ReactNode; size?: string; narrow?: string }) {
  return (
    <section aria-labelledby="page-title" className="relative overflow-clip border-b border-line">
      <div className="wrap relative flex min-h-[15rem] flex-col justify-end pt-12 pb-10 md:min-h-[21rem] lg:pt-16 lg:pb-14">
        {stage && <div className="absolute inset-0 max-md:hidden">{stage}</div>}
        <Split as="h1" id="page-title" by="word" lines={[title]} stagger={55} className="z-over block max-w-3xl text-[clamp(2rem,1.3rem+3vw,3.5rem)] leading-[1.05] font-bold tracking-[-0.03em] md:max-w-[60%]" />
        <Reveal eager as="p" delay={180} y={12} className="z-over mt-4 max-w-xl text-[1.0625rem] leading-7 text-muted md:max-w-[52%]">
          {lede}
        </Reveal>
        {children ? (
          <Reveal eager delay={280} y={12} className="z-over mt-6 md:max-w-[60%]">
            {children}
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}

/** Section heading that rises from a mask. */
export function SceneHead({ title, id, className }: { index?: string; eyebrow?: string; title: string; id: string; dark?: boolean; className?: string; size?: string }) {
  return (
    <div className={className}>
      <Split as="h2" id={id} by="word" lines={[title]} stagger={45} className="h-section block" />
    </div>
  );
}

/** Closing band: one link to the next page; the mark assembles beside it. */
export function NextPage({ href, label }: { href: string; label: string; kicker?: string }) {
  const { t } = useLang();
  return (
    <section aria-label={t('Дараагийн хуудас', 'Next page')} className="on-dark z-over relative overflow-clip bg-charcoal text-on-dark">
      <div className="wrap flex items-center justify-between gap-6 py-10 lg:py-14">
        <Link href={href} className="next-link group flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-sm text-on-dark-muted">{t('Дараагийн хуудас', 'Next page')}</span>
          <span className="flex items-center gap-2 text-[clamp(1.5rem,1.1rem+1.6vw,2.25rem)] leading-tight font-bold tracking-[-0.025em]">
            {label}
            <ArrowUpRight aria-hidden className="next-arrow size-7 shrink-0 text-orange" />
          </span>
        </Link>
        <AssembleMark className="hidden size-24 shrink-0 sm:block" />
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
