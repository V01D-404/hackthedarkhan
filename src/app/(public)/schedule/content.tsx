'use client';

// SCHEDULE — the rays line up and point the way; the day is one ribbon, then one row per block whose
// bar is as long as the block lasts. Everything here is a proposal and says so.
import { AlertTriangle } from 'lucide-react';
import { Reveal } from '@/components/motion/reveal';
import { COVER, DAY_END, DAY_START, DayRibbon, duration, KIND_BG, NextPage, PageHero, SceneHead, WIDE } from '@/components/public/page-kit';
import { ScheduleLegend } from '@/components/public/sections';
import { SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag } from '@/components/ui/primitives';
import { EVENT, SCHEDULE } from '@/lib/demo/config';
import { OpsState, useOps } from '@/features/ops/kit';
import { LIVE } from '@/lib/app-mode';
import { PUBLIC_EVENT_FACTS } from '@/lib/public-event-facts';
import { useLang } from '@/lib/i18n/lang';

const LONGEST = Math.max(...SCHEDULE.map((_, i) => duration(i)));

type PublishedSchedule = {
  schedulePublished: boolean;
  schedule: { id: string; startsAt: string; titleMn: string; titleEn: string }[];
  facts: { dateConfirmed: boolean; eventDate: string; venueConfirmed: boolean; venueName: string };
};

export function ScheduleContent() {
  return LIVE ? <LiveSchedule /> : <ScheduleLayout />;
}

function LiveSchedule() {
  const { data, error } = useOps<PublishedSchedule>('public', 30_000);
  const { t } = useLang();
  if (data?.schedulePublished && data.schedule.length && !error) return <ScheduleLayout approved={data} />;
  return (
    <div className="relative">
      <SignalCanvas anchored />
      <PageHero index="C" eyebrow={t('Хөтөлбөр', 'Programme')} title={t('Хакатоны өдөр.', 'Hackathon day.')}
        lede={t('Албан ёсны хөтөлбөрийг энд нийтэлнэ.', 'The official programme will be published here.')}
        stage={<SignalStage pose="path" className="absolute top-20 right-4 h-[26vw] w-[86vw] md:top-[3%] md:right-[3%] md:h-[24%] md:w-[52%]" />}>
        <div className="flex flex-wrap gap-2">
          <LiveFactTags facts={data?.facts} />
        </div>
      </PageHero>
      <section className={cx(COVER, 'bg-paper')}><div className={cx(WIDE, 'py-16 lg:py-24')}>
        <OpsState error={error} loading={!data}>
          <p className="font-display text-3xl font-bold">{t('Хөтөлбөр хараахан нийтлэгдээгүй байна.', 'The programme has not been published yet.')}</p>
        </OpsState>
      </div></section>
      <NextPage href="/faq" label="FAQ" kicker="D" />
    </div>
  );
}

function LiveFactTags({ facts }: { facts?: PublishedSchedule['facts'] }) {
  const { t } = useLang();
  const date = facts?.dateConfirmed && facts.eventDate;
  const venue = facts?.venueConfirmed && facts.venueName;
  return <>
    <StatusTag tone={date ? 'success' : 'neutral'}>{date || t(PUBLIC_EVENT_FACTS.selectedDate)}</StatusTag>
    <StatusTag tone="success">{venue || t(PUBLIC_EVENT_FACTS.venue)}</StatusTag>
  </>;
}

function ScheduleLayout({ approved }: { approved?: PublishedSchedule }) {
  const { t } = useLang();
  const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} ${t('ц', 'h')}${m % 60 ? ` ${m % 60} ${t('мин', 'min')}` : ''}` : `${m} ${t('мин', 'min')}`);
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        index="C"
        eyebrow={approved ? t('Батлагдсан хуваарь', 'Published programme') : t('Өдрийн хуваарь · санал', 'The day · proposed')}
        title={approved ? t('Өдрийн хөтөлбөр', 'Programme') : t('Нэг өдөр. 15 цаг.', 'One day. 15 hours.')}
        size="text-[19vw] md:text-[clamp(4rem,min(15vw,27svh),15rem)]"
        narrow="lg:max-w-[80%]"
        lede={approved ? t('Зохион байгуулагчийн нийтэлсэн хөтөлбөр.', 'The programme published by the organizers.') : t(
          `Удирдамжийн төсөл: 2027.03.13, ${EVENT.defaultDay.mn}, хонолтгүй. Зохион байгуулагч батлах хүртэл цагийн хуваарь өөрчлөгдөж болно; өөрчлөлтийг албан ёсны сувгаар бүгдэд адил зарлана.`,
          `Draft regulation: 13 March 2027, ${EVENT.defaultDay.en}, no overnight. Timings may change until the organizers approve them; any change is announced equally through official channels.`,
        )}
        stage={<SignalStage pose="path" className="absolute top-20 right-4 h-[26vw] w-[86vw] md:top-[3%] md:right-[3%] md:h-[24%] md:w-[52%]" />}
      >
        <div className="flex flex-wrap gap-2">
          {approved ? <LiveFactTags facts={approved.facts} /> : <>
            <StatusTag tone="pending">{t('Огноо хүлээгдэж байна', 'Date pending')}</StatusTag>
            <StatusTag tone="pending">{t('Танхим баталгаажаагүй', 'Venue pending')}</StatusTag>
          </>}
          <StatusTag tone="neutral">{t('Хонолтгүй', 'No overnight')}</StatusTag>
        </div>
      </PageHero>

      {approved ? (
        <section className={cx(COVER, 'bg-paper')} aria-label={t('Хөтөлбөр', 'Programme')}>
          <div className={cx(WIDE, 'py-16 lg:py-24')}>
            <Reveal as="ol" stagger className="rows border-t border-charcoal">
              {approved.schedule.map((item) => (
                <li key={item.id} className="row grid grid-cols-[clamp(6.5rem,15vw,14rem)_1fr] items-baseline gap-4 border-b border-charcoal py-5">
                  <time dateTime={item.startsAt} className="font-display text-4xl font-extrabold tabular-nums">{item.startsAt}</time>
                  <h2 className="font-display text-3xl font-extrabold">{t(item.titleMn, item.titleEn)}</h2>
                </li>
              ))}
            </Reveal>
          </div>
        </section>
      ) : <section aria-labelledby="day-h" className={cx(COVER, 'bg-paper')}>
        <div className={cx(WIDE, 'py-16 lg:py-24')}>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <SceneHead index="01" eyebrow={t('Нэг шугамаар', 'On one line')} id="day-h" title="07:00 → 22:00" className="lg:col-span-7" size="text-[clamp(3rem,10vw,9.5rem)]" />
            <div className="lg:col-span-4 lg:col-start-9">
              <p className="eyebrow mb-3 text-muted">{t('Тайлбар', 'Legend')}</p>
              <ScheduleLegend />
            </div>
          </div>
          <div className="mt-12">
            <DayRibbon />
          </div>

          <div className="mt-10 grid gap-x-8 gap-y-12 lg:mt-16 lg:grid-cols-12">
            <Reveal as="ol" stagger className="rows border-t border-charcoal lg:col-span-8">
              {SCHEDULE.map((it, i) => {
                const m = duration(i);
                return (
                  <li key={it.time} className="row grid grid-cols-[clamp(6.5rem,15vw,14rem)_1fr] gap-x-3 border-b border-charcoal py-5 sm:gap-x-8 lg:py-6">
                    <time className="font-display text-[clamp(2.5rem,6vw,5.25rem)] leading-[0.8] font-extrabold tabular-nums">{it.time}</time>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                        <h3 className="font-display text-[clamp(1.6rem,3vw,2.6rem)] leading-[0.95] font-extrabold uppercase">{t(it.title)}</h3>
                        <span className="font-mono text-xs font-semibold text-muted tabular-nums">{span(m)}</span>
                      </div>
                      <p className="mt-2 leading-6 text-muted">{t(it.detail)}</p>
                      {/* as long as the block lasts, relative to the longest block of the day */}
                      <span aria-hidden className={cx('grow-x mt-4 block h-1.5', KIND_BG[it.kind])} style={{ width: `${Math.max(4, (m / LONGEST) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </Reveal>

            <aside className="space-y-8 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
              <div role="note" className="flex gap-3 border border-dashed border-warning bg-warning-soft p-5 text-warning">
                <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <p className="font-bold">{t('Батлагдаагүй хуваарь', 'Schedule not approved')}</p>
                  <p className="mt-1 text-sm leading-6">
                    {t('Албан ёсны удирдамжийн төслийн хуваарь. Зохион байгуулагч батлах хүртэл өөрчлөгдөж болно.', 'The schedule from the draft official regulation. It may change until the organizers approve it.')}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-2 border-y border-charcoal">
                <div className="py-4 pr-3">
                  <dt className="eyebrow text-muted">{t('Нийт', 'In total')}</dt>
                  <dd className="font-display mt-1 text-5xl leading-none font-extrabold tabular-nums">{span(DAY_END - DAY_START)}</dd>
                </div>
                <div className="border-l border-charcoal py-4 pl-3">
                  <dt className="eyebrow text-muted">{t('Блок', 'Blocks')}</dt>
                  <dd className="font-display mt-1 text-5xl leading-none font-extrabold tabular-nums">{SCHEDULE.length}</dd>
                </div>
              </dl>
              <div>
                <p className="eyebrow mb-3 text-muted">{t('Анхаарах', 'Notes')}</p>
                <ul className="border-t border-charcoal text-[0.9375rem] leading-6">
                  {[
                    t('Хонох хөтөлбөр байхгүй.', 'No overnight programme.'),
                    t('Төсөл илгээх хугацаа 16:15-д дуусна.', 'Project submission closes at 16:15.'),
                    t('Ус, завсарлага, амралт, эрт гарах боломжийг хангана.', 'Water, breaks, rest and early leave are ensured.'),
                    t('Хүүхдийг зөвхөн зөвшөөрөгдсөн насанд хүрэгчид хүлээлгэн өгч, ирц ба гарцыг бүртгэнэ.', 'Children are handed only to an authorised adult; check-in and check-out are recorded.'),
                  ].map((n) => (
                    <li key={n} className="border-b border-charcoal/25 py-3">
                      {n}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>}

      <NextPage href="/faq" label="FAQ" kicker="D" />
    </div>
  );
}
