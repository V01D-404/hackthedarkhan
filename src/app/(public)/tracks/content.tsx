'use client';

// TRACKS — three rays, three tracks. The sculpture stands in a row beside every chapter and the ray of the
// chapter being read steps forward (charcoal · cobalt · orange). The rubric covers the canvas; the rays
// reassemble in the closing band.
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Reveal } from '@/components/motion/reveal';
import { NextPage, PageHero, SceneHead, WIDE } from '@/components/public/page-kit';
import { TRACK_COPY } from '@/components/public/sections';
import { setActiveTrack } from '@/components/signal/bus';
import { RowFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag, trackSwatch } from '@/components/ui/primitives';
import { CATEGORIES, categorySub, EVENT, RUBRIC, RUBRIC_TOTAL } from '@/lib/demo/config';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';
import { LIVE } from '@/lib/app-mode';
import { LiveTrackList } from '@/features/landing/published-event';

const NON_CODERS: Record<string, L[]> = {
  digital: [
    l('Хэрэглэгчийн судалгаа, интерфэйсийн зураг', 'User research and interface sketches'),
    l('Тест, чанарын шалгалт', 'Testing and quality checks'),
    l('Илтгэл, демо бичлэг', 'Pitching and demo videos'),
  ],
  engineering: [
    l('Картон, мод, 3D загварын прототип', 'Cardboard, wood or 3D-model prototypes'),
    l('Хэмжилт, туршилтын тэмдэглэл', 'Measurements and test notes'),
    l('Аюулгүй ажиллагааны төлөвлөгөө', 'A safety plan'),
  ],
  open: [
    l('Бизнес загвар, зардлын тооцоо', 'Business model and cost estimate'),
    l('Хэрэглэгчийн ярилцлага', 'User interviews'),
    l('Бүтээгдэхүүн, үйлчилгээний загвар', 'Product or service design'),
  ],
};

// One ray per track — the same colours the sculpture takes in its row pose.
const TONE = [
  { ray: 'var(--color-charcoal-2)', bg: 'bg-cream' },
  { ray: 'var(--color-cobalt)', bg: 'bg-cobalt-soft' },
  { ray: 'var(--color-orange)', bg: 'bg-orange-soft' },
];
const RAYS = TONE.map((x) => x.ray);

export function TracksContent() {
  return LIVE ? <LiveTracksPage /> : <PresentationTracksPage />;
}

function LiveTracksPage() {
  const { t } = useLang();
  const rules = [
    [t('Баг', 'Team'), t('Нэг баг 4 хүртэл гишүүнтэй. Нэг баг нэг чиглэлд оролцоно.', 'Up to four people per team. One team enters one track.')],
    [t('Бүтээл', 'Build'), t('Код, төхөөрөмж, биет загвар, үйлчилгээний санаа — аль нь ч болно.', 'Code, hardware, a physical model or a service idea all count.')],
    [t('Шүүлт', 'Judging'), t('Бүх чиглэлийг нэг шалгуураар, хүн шүүнэ.', 'Every track is judged by people against one rubric.')],
  ];
  return (
    <div className="relative">
      <SignalCanvas anchored />
      <PageHero
        title={t('Чиглэлүүд', 'Tracks')}
        lede={t('Сонирхол, ур чадвартаа тохирох чиглэлээ сонго. Кодоор ч, гараар ч бүтээж болно.', 'Choose the track that fits your interests and skills. Build with code or with your hands.')}
        stage={<SignalStage pose="row" fallback={<RowFallback active={0} colors={RAYS} />} className="absolute top-[8%] right-[3%] h-[84%] w-[30%]" />}
      />
      <section aria-label={t('Чиглэлүүд', 'Tracks')} className="z-over relative bg-cream">
        <div className="wrap py-12 lg:py-16">
          <LiveTrackList detail />
        </div>
      </section>
      <section aria-labelledby="rules-h" className="z-over relative border-t border-line bg-paper">
        <div className="wrap py-12 lg:py-16">
          <h2 id="rules-h" className="h-section mb-6">
            {t('Бүх чиглэлд адил', 'The same for every track')}
          </h2>
          <Reveal as="dl" stagger className="grid gap-x-10 divide-y divide-line border-y border-line md:grid-cols-3 md:divide-x md:divide-y-0 md:border-y-0">
            {rules.map(([k, v]) => (
              <div key={k} className="py-4 md:px-6 md:py-1 md:first:pl-0">
                <dt className="font-semibold">{k}</dt>
                <dd className="mt-1 text-[0.9375rem] leading-6 text-muted">{v}</dd>
              </div>
            ))}
          </Reveal>
        </div>
      </section>
      <NextPage href="/schedule" label={t('Хуваарь', 'Schedule')} />
    </div>
  );
}

function PresentationTracksPage() {
  const { t } = useLang();
  const total = CATEGORIES.reduce((a, c) => a + c.proposedSeats, 0);
  const [active, setActive] = useState(0);
  const chapters = useRef<(HTMLElement | null)[]>([]);

  // The chapter crossing the middle of the screen selects its ray.
  useEffect(() => {
    setActiveTrack(0);
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = chapters.current.indexOf(e.target as HTMLElement);
          if (i >= 0) {
            setActiveTrack(i);
            setActive(i);
          }
        }
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    chapters.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="relative">
      <SignalCanvas />

      <PageHero
        index="B"
        eyebrow={t('Бүтээх чиглэл · 3', 'Build tracks · 3')}
        title={t('Кодоор ч, гараар ч бүтээ.', 'Build with code or with your hands.')}
        lede={t(
          'Гурван санал болгож буй чиглэл. Энэ бол зөвхөн програмчлалын эсвэл зөвхөн hardware-ийн тэмцээн биш. Чиглэл бүрээс нэг ялагч, нийтээс Grand Prize санал болгож байна.',
          'Three proposed tracks. This is not only a programming contest, nor only a hardware one. One winner per track and an overall Grand Prize are proposed.',
        )}
        narrow="lg:max-w-[62%]"
        stage={<SignalStage pose="row" fallback={<RowFallback active={active} colors={RAYS} />} className="absolute top-10 right-0 h-[50vw] w-[62vw] md:top-[7%] md:right-[2%] md:h-[66%] md:w-[34%]" />}
      >
        {/* Proportional seat bar: one region, three segments — proximity + common region */}
        <div className="bg-cream/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="eyebrow text-muted">{t(`Нийт ${total} суудал = ${EVENT.targetBase} жишиг`, `${total} seats in total = ${EVENT.targetBase} benchmark`)}</p>
            <StatusTag tone="pending">{t('Суудлын хуваарилалт — санал', 'Seat split — proposed')}</StatusTag>
          </div>
          <ul className="mt-3 flex border-y border-charcoal" aria-label={t('Суудлын хуваарилалт', 'Seat split')}>
            {CATEGORIES.map((c, i) => (
              <li key={c.id} className={cx('min-w-0 py-3', i > 0 && 'border-l border-charcoal pl-3')} style={{ width: `${(c.proposedSeats / total) * 100}%` }}>
                <span aria-hidden className={cx('block h-2 w-[calc(100%-0.75rem)]', trackSwatch[c.id])} />
                <p className="font-display mt-2 text-3xl leading-none font-extrabold tabular-nums sm:text-4xl">{c.proposedSeats}</p>
                <a href={`#${c.id}`} className="mt-1 block truncate text-xs font-semibold underline-offset-2 hover:underline">
                  {c.short}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </PageHero>

      {CATEGORIES.map((c, i) => {
        const copy = TRACK_COPY[c.id];
        return (
          <section
            key={c.id}
            id={c.id}
            ref={(el) => {
              chapters.current[i] = el;
            }}
            aria-labelledby={`${c.id}-h`}
            className={cx('relative scroll-mt-20 overflow-clip border-b border-charcoal', TONE[i].bg)}
          >
            <div className={cx(WIDE, 'grid gap-x-8 gap-y-6 py-16 lg:grid-cols-12 lg:py-24')}>
              {/* the exhibited rays: beside the chapter on desktop, above it on small screens */}
              <div className="relative h-[72vw] sm:h-[52vw] lg:sticky lg:top-[12svh] lg:order-2 lg:col-span-5 lg:h-[74svh] lg:self-start">
                <p aria-hidden className="track-numeral font-display absolute top-0 right-0 text-[clamp(9rem,24vw,22rem)] leading-[0.74] font-black tabular-nums">
                  {c.index}
                </p>
                <SignalStage pose="row" fallback={<RowFallback active={i} colors={RAYS} />} className="absolute inset-x-[4%] top-[6%] bottom-0" />
              </div>

              {/* small screens: the text is opaque, so the rays pass behind it on their way to the next chapter */}
              <div className={cx('z-over -mx-4 px-4 md:-mx-8 md:px-8 lg:order-1 lg:col-span-7 lg:mx-0 lg:bg-transparent lg:px-0', TONE[i].bg)}>
                <p className="eyebrow flex items-center gap-3 text-muted">
                  <span aria-hidden className={cx('h-3 w-8', trackSwatch[c.id])} />
                  {t('Чиглэл', 'Track')} {c.index} / 03
                </p>
                <h2 id={`${c.id}-h`} className="display-xl mt-5 text-[clamp(3.1rem,9.5vw,9.5rem)] leading-[0.82]">
                  {c.name}
                </h2>
                <p className="mt-4 text-xl font-semibold">{t(categorySub(c))}</p>
                <p className="mt-6 max-w-2xl text-[1.1875rem] leading-8">{t(copy.lede)}</p>

                <Reveal stagger className="mt-12 grid gap-x-8 gap-y-10 border-t border-charcoal pt-8 sm:grid-cols-2">
                  <div>
                    <h3 className="eyebrow text-muted">{t('Жишээ төсөл', 'Example projects')}</h3>
                    <ul className="mt-4">
                      {copy.examples.map((e, k) => (
                        <li key={e.en} className="flex gap-4 border-b border-charcoal/25 py-3 text-[1.0625rem] leading-6 font-semibold">
                          <span className="font-mono text-xs font-semibold text-muted tabular-nums">0{k + 1}</span>
                          {t(e)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="eyebrow text-muted">{t('Код бичдэггүй бол', 'If you don’t code')}</h3>
                    <ul className="mt-4">
                      {NON_CODERS[c.id].map((e) => (
                        <li key={e.en} className="flex gap-4 border-b border-charcoal/25 py-3 text-[1.0625rem] leading-6">
                          <span aria-hidden className={cx('mt-2 size-2 shrink-0', trackSwatch[c.id])} />
                          {t(e)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>

                <Reveal as="dl" className="mt-10 grid grid-cols-[auto_1fr] items-end gap-x-8 gap-y-6 border-t border-charcoal pt-6 sm:grid-cols-[auto_1fr_1fr]">
                  <div>
                    <dt className="eyebrow text-muted">{t('Санал суудал', 'Proposed seats')}</dt>
                    <dd className="font-display mt-1 text-[clamp(4.5rem,9vw,8rem)] leading-[0.8] font-extrabold tabular-nums">{c.proposedSeats}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow text-muted">{t('Шагнал', 'Prize')}</dt>
                    <dd className="mt-2 leading-6 font-semibold">{t('1 ялагч · санхүүжилт батлагдсаны дараа', '1 winner · once funding is confirmed')}</dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="eyebrow text-muted">{t('Хэнд тохирох вэ', 'Who it suits')}</dt>
                    <dd className="mt-2 leading-6">{t(copy.forYou)}</dd>
                  </div>
                </Reveal>
              </div>
            </div>
          </section>
        );
      })}

      {/* One rubric for every track */}
      <section aria-labelledby="rubric-h" className="on-dark z-over bg-charcoal text-on-dark">
        <div className={cx(WIDE, 'grid gap-x-8 gap-y-12 py-20 lg:grid-cols-12 lg:py-28')}>
          <div className="lg:col-span-5">
            <SceneHead dark index="04" eyebrow={t('Нэг шалгуур · бүх чиглэл', 'One rubric · every track')} id="rubric-h" title={t(`${RUBRIC_TOTAL} оноо. Хүн шүүнэ.`, `${RUBRIC_TOTAL} points. Humans judge.`)} />
            <p className="mt-8 max-w-md text-[1.0625rem] leading-8 text-on-dark-muted">
              {t(
                'Шүүгч бүр бие даан үнэлж, дор хаяж хоёр үнэлгээ авна. Сонирхлын зөрчилтэй шүүгч татгалзана. AI зөвхөн нотолгоо цэгцлэхэд туслах — нэмэлт оноо өгөхгүй.',
                'Each judge scores independently and every project gets at least two reviews. A judge with a conflict of interest recuses. AI only helps organise evidence — it never adds points.',
              )}
            </p>
            <Link href="/judge" className="btn btn-outline mt-8">
              {t('Шүүгчийн demo самбар', 'Judge demo panel')} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Reveal as="ol" stagger className="lg:col-span-6 lg:col-start-7">
            {RUBRIC.map((r) => (
              <li key={r.id} className="grid grid-cols-[5.5rem_1fr] items-center gap-x-5 border-b border-charcoal-3 py-5 first:border-t sm:grid-cols-[8rem_1fr]">
                <span className="font-display text-[clamp(3.75rem,7vw,6rem)] leading-[0.8] font-extrabold text-orange tabular-nums">{r.max}</span>
                <div>
                  <p className="text-lg font-semibold">{t(r.label)}</p>
                  <p className="text-sm leading-6 text-on-dark-muted">{t(r.hint)}</p>
                  <div className="mt-3 h-1.5 bg-charcoal-3">
                    <div className="grow-x h-full bg-orange" style={{ width: `${(r.max / 30) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      <NextPage href="/schedule" label={t('Хуваарь', 'Schedule')} kicker="C" />
    </div>
  );
}
