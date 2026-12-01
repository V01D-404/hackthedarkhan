'use client';

// HOME — "THE FIRST SIGNAL". One continuous sequence in six scenes; the three-ray sculpture
// (components/signal) travels through all of them on a single fixed canvas:
//   1 Signal (assembled) → 2 Deconstruction (rays frame the page) → 3 Playground (one ray per track)
//   → 4 Gathering (rays behind the images) → 5 Journey (rays point the way) → 6 Next signal (reassembled).
// Section backgrounds sit under the canvas; anything marked .z-over sits above it.
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { ASSETS } from '@/components/brand/assets';
import { ConceptLabel } from '@/components/brand/brand';
import { Reveal, Split, Wipe } from '@/components/motion/reveal';
import { DayRibbon, WIDE } from '@/components/public/page-kit';
import { JourneyRail, LinkArrow, ScheduleTimeline } from '@/components/public/sections';
import { setActiveTrack } from '@/components/signal/bus';
import { Converge, MarkFallback, RowFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag } from '@/components/ui/primitives';
import { EntryAction } from '@/features/landing/entry-action';
import { LiveHomePage } from '@/features/landing/live-home-page';
import { ApprovedSponsors } from '@/features/landing/approved-sponsors';
import { LiveEventFacts, LiveProgrammePreview, LiveTrackList } from '@/features/landing/published-event';
import { LIVE } from '@/lib/app-mode';
import { TarvagaGuide } from '@/features/guide/tarvaga-guide';
import { CATEGORIES, categorySub, EVENT, SCHEDULE } from '@/lib/demo/config';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';


const PLAN = [
  { v: '50–80', l: l('Builder', 'Builders'), t: l('Санал', 'Proposed') },
  { v: '≤ 4', l: l('Хүнтэй баг', 'Per team'), t: l('Шийдсэн', 'Decided') },
  { v: '12', l: l('Цаг · нэг өдөр', 'Hours · one day'), t: l('Санал', 'Proposed') },
  { v: '3', l: l('Бүтээлийн чиглэл', 'Tracks'), t: l('Санал', 'Proposed') },
];

const MANIFESTO = l('Дарханд нэг өдөр цуглаж, санаагаа бодит болгоно.', 'One day in Darkhan to bring ideas to life.');

// One ray per track: charcoal, cobalt, orange (the same colours the sculpture takes in this scene).
const TRACK_TONE = [
  { ray: 'var(--color-charcoal-2)', bg: 'bg-cream' },
  { ray: 'var(--color-cobalt)', bg: 'bg-cobalt-soft' },
  { ray: 'var(--color-orange)', bg: 'bg-orange-soft' },
];

/** Scene 3 — the tracks as three exhibited objects; choosing one brings its ray forward. */
function TrackExperience() {
  const { t } = useLang();
  const [active, setActive] = useState(0);
  const pick = (i: number) => {
    setActiveTrack(i);
    setActive(i);
  };
  const c = CATEGORIES[active];
  return (
    <section aria-labelledby="tracks" className={cx('relative overflow-clip border-t border-charcoal transition-colors duration-700', TRACK_TONE[active].bg)}>
      <div className={cx(WIDE, 'grid min-h-[min(100svh,60rem)] gap-y-2 py-14 lg:grid-cols-12 lg:gap-x-8 lg:py-20')}>
        <div className="z-over order-2 flex flex-col lg:order-1 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="tracks" className="eyebrow text-muted">
              02 — {t('Бүтээх чиглэл', 'Build tracks')}
            </h2>
            <StatusTag tone="pending">{t('Санал', 'Proposed')}</StatusTag>
          </div>
          <ul className="mt-8 lg:mt-auto">
            {CATEGORIES.map((cat, i) => (
              <li key={cat.id} className="border-t border-charcoal last:border-b">
                <button
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => pick(i)}
                  onMouseEnter={() => pick(i)}
                  onFocus={() => pick(i)}
                  className="track-pick flex w-full items-baseline gap-4 py-4 text-left lg:py-5"
                >
                  <span className="font-mono text-sm font-semibold tabular-nums">{cat.index}</span>
                  <span className="font-display text-[clamp(2.1rem,5.4vw,5.25rem)] leading-[0.88] font-extrabold uppercase">{cat.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <div key={c.id} className="swap-in mt-6 flex flex-wrap items-end justify-between gap-4 lg:mt-8">
            <p className="max-w-md text-lg leading-7 font-semibold">
              {t(categorySub(c))}
              <span className="mt-1 block font-mono text-sm font-semibold text-muted">
                {c.proposedSeats} {t('суудал · санал', 'seats · proposed')}
              </span>
            </p>
            <Link href={`/tracks#${c.id}`} className="btn btn-dark">
              {t('Чиглэлийг үзэх', 'Open track')} <ArrowUpRight className="size-5" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="relative order-1 min-h-[78vw] sm:min-h-[56vw] lg:order-2 lg:col-span-6 lg:min-h-0">
          <p key={c.id} aria-hidden className="track-numeral swap-in font-display absolute top-0 right-0 text-[clamp(9rem,26vw,24rem)] leading-[0.74] font-black tabular-nums">
            {c.index}
          </p>
          <SignalStage pose="row" fallback={<RowFallback active={active} colors={TRACK_TONE.map((x) => x.ray)} />} className="absolute top-[6%] right-[2%] bottom-[2%] left-[4%] lg:left-[12%]" />
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { t, lang } = useLang();
  const words = t(MANIFESTO).split(' ');
  if (LIVE) return <LiveHomePage />;
  return (
    <div className="relative">
      <SignalCanvas />

      {/* ───────── 1 · THE SIGNAL — the mark assembles; the headline sits behind and in front of it ───────── */}
      <section aria-labelledby="hero-title" className="relative overflow-clip">
        <div className={cx(WIDE, 'relative flex min-h-[calc(100svh-6.3rem)] flex-col pt-5 pb-8 lg:pt-7 lg:pb-10')}>
          <Reveal eager as="p" className="eyebrow z-over flex flex-wrap items-center gap-x-3 gap-y-1 text-muted" y={0}>
            <span className="text-charcoal">{EVENT.organizer}</span>
            <span aria-hidden className="h-px w-8 bg-line-strong" />
            {t('Үндэсний нээлттэй инновацын хакатон', 'National open innovation hackathon')}
            <span className="ml-auto hidden font-mono text-muted sm:inline">49.48°N 105.97°E</span>
          </Reveal>

          <div className="relative mt-[52vw] md:mt-6">
            <SignalStage pose="mark" fallback={<MarkFallback />} className="absolute -top-[60vw] -right-[9vw] aspect-square w-[70vw] md:top-[1%] md:right-[-2vw] md:w-[min(37vw,66svh)]" />
            <h1 id="hero-title" aria-label="Hack the Darkhan" className="display-xl text-[min(21.5vw,39svh)] leading-[0.8] text-charcoal md:text-[min(19vw,31svh)]">
              {/* line 1 lies under the canvas: the rays pass in front of it */}
              <span className="drift block" style={{ '--drift': '-9vw' } as CSSProperties}>
                <Converge text="Hack the" delay={60} />
              </span>
              {/* line 2 lies over the canvas: it passes in front of the rays */}
              <span className="drift z-over block" style={{ '--drift': '7vw' } as CSSProperties}>
                <Converge text="Darkhan" delay={200} />
              </span>
            </h1>
          </div>

          <div className="z-over mt-8 grid gap-8 lg:mt-auto lg:grid-cols-12 lg:items-end lg:pt-6">
            <div className="lg:col-span-6">
              <p className="font-display text-[clamp(1.9rem,3.4vw,3rem)] leading-[0.92] font-extrabold text-orange-ink uppercase">
                <Reveal eager as="span" className="block" delay={700} y={0}>
                  {t('Бодит санаа.', 'Real ideas.')}
                </Reveal>
                <Reveal eager as="span" className="block" delay={820} y={0}>
                  {t('Бодит бүтээл.', 'Real builds.')}
                </Reveal>
              </p>
              <Reveal eager delay={940} y={0} className="mt-5 flex flex-col gap-3 sm:flex-row">
                <EntryAction />
                <Link href={LIVE ? "/about" : "/about#proposal"} className="btn btn-lg btn-outline">
                  {LIVE ? t('Хакатоны тухай', 'About the event') : t('Төслийн санал', 'Proposal')}
                </Link>
              </Reveal>
            </div>
            {LIVE ? <LiveEventFacts /> : <Reveal eager as="ul" stagger delay={1000} y={0} className="grid grid-cols-3 border-y border-charcoal bg-cream/70 lg:col-span-5 lg:col-start-8" aria-label={t('Үндсэн мэдээлэл', 'Key facts')}>
              <li className="px-3 py-4">
                <p className="eyebrow text-muted">{t('Хэзээ', 'When')}</p>
                <p className="font-display mt-1 text-2xl leading-none font-extrabold uppercase sm:text-3xl">2027 / 01</p>
                <p className="mt-2 text-xs font-semibold text-warning">{t('Хүлээгдэж буй', 'Pending')}</p>
              </li>
              <li className="border-l border-charcoal px-3 py-4">
                <p className="eyebrow text-muted">{t('Хаана', 'Where')}</p>
                <p className="font-display mt-1 text-2xl leading-none font-extrabold uppercase sm:text-3xl">{t('Дархан', 'Darkhan')}</p>
                <p className="mt-2 text-xs font-semibold text-muted">{t(EVENT.format)}</p>
              </li>
              <li className="border-l border-charcoal px-3 py-4">
                <p className="eyebrow text-muted">{t('Хэр удаан', 'How long')}</p>
                <p className="font-display mt-1 text-2xl leading-none font-extrabold uppercase sm:text-3xl">{t('1 өдөр', '1 day')}</p>
                <p className="mt-2 text-xs font-semibold text-muted">12–15 цаг · санал</p>
              </li>
            </Reveal>}
          </div>
        </div>
      </section>

      {/* ───────── 2 · DECONSTRUCTION — pinned; the rays separate and frame the sentence ───────── */}
      <section aria-labelledby="mission" className="scene-pin relative h-[210svh] border-t border-line">
        <SignalStage pose="frame" className="sticky top-0 h-[100svh]" />
        <div className="pointer-events-none absolute inset-0">
          <div className="sticky top-0 z-[2] flex h-[100svh] items-center">
            <div className={WIDE}>
              <p className="eyebrow text-muted">01 — {t('Зорилго', 'Mission')}</p>
              <h2 id="mission" aria-label={t(MANIFESTO)} className="display-xl mt-5 max-w-[15ch] text-[clamp(3rem,10.5vw,10.5rem)] leading-[0.84]">
                {words.map((w, i) => (
                  <span key={`${lang}-${i}`} aria-hidden className="pin-word inline-block pr-[0.2em]" style={{ '--i': i } as CSSProperties}>
                    {w}
                  </span>
                ))}
              </h2>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── 3 · THE PLAYGROUND ───────── */}
      {LIVE ? <section aria-labelledby="tracks" className="relative overflow-clip border-t border-charcoal bg-cream">
        <div className={cx(WIDE, 'z-over relative grid gap-8 py-16 lg:grid-cols-12 lg:py-24')}>
          <div className="lg:col-span-7"><h2 id="tracks" className="display-xl mb-10 text-[clamp(3rem,8vw,7rem)]">{t('Бүтээх чиглэл.', 'Build tracks.')}</h2><LiveTrackList /></div>
          <SignalStage pose="row" fallback={<RowFallback active={0} colors={TRACK_TONE.map((x) => x.ray)} />} className="min-h-[35vw] lg:col-span-5 lg:min-h-0" />
        </div>
      </section> : <TrackExperience />}

      {/* ───────── 4 · THE GATHERING — concept visuals only: there is no past event to photograph ───────── */}
      <section aria-labelledby="gathering" className="relative overflow-clip border-t border-charcoal">
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <div className="z-over flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow text-muted">03 — {t('Цугларалт', 'The gathering')}</p>
              <Split as="h2" id="gathering" lines={lang === 'mn' ? ['Нэг өдөр.', 'Нэг танхим.'] : ['One day.', 'One room.']} className="display-xl mt-4 block text-[clamp(3.25rem,11vw,10rem)] leading-[0.84]" />
            </div>
            <p className="max-w-xs text-sm leading-6 font-semibold text-muted">{t('Hack the Darkhan-ийн брэндийн дүрслэл.', 'Hack the Darkhan brand illustrations.')}</p>
          </div>

          <SignalStage pose="peek" className="relative mt-12 lg:mt-16 lg:aspect-[16/9]">
            <div className="grid gap-5 lg:block">
              <Wipe as="figure" className="z-over relative overflow-hidden rounded-lg border border-charcoal lg:absolute lg:top-0 lg:left-0 lg:w-[62%]">
                <Image src={ASSETS.stage.src} width={ASSETS.stage.w} height={ASSETS.stage.h} alt={t('Тайзны концепц: улбар шар дэвсгэр дээр HACK THE DARKHAN бичигтэй дэлгэц', 'Stage concept: a screen with the HACK THE DARKHAN lettering on an orange backdrop')} sizes="(min-width: 1024px) 62vw, 100vw" className="aspect-[3/2] w-full object-cover" />
                <ConceptLabel className="absolute top-3 left-3">{t('Тайзны дүрслэл', 'Stage illustration')}</ConceptLabel>
              </Wipe>
              <Wipe as="figure" delay={120} className="z-over parallax relative overflow-hidden rounded-lg border border-charcoal lg:absolute lg:top-[24%] lg:right-0 lg:w-[45%]">
                <Image src={ASSETS.posters.src} width={ASSETS.posters.w} height={ASSETS.posters.h} alt={t('Улбар шар, цайвар гурван постер ханан дээр: HACK THE DARKHAN бичиг, тарвага, гурван туяат тэмдэг', 'Three orange and cream posters on a wall: the HACK THE DARKHAN lettering, the marmot and the three-ray mark')} sizes="(min-width: 1024px) 45vw, 100vw" className="aspect-[3/2] w-full object-cover" />
                <ConceptLabel className="absolute top-3 left-3">{t('Брэнд постер', 'Brand poster')}</ConceptLabel>
              </Wipe>
              <Wipe as="figure" delay={220} className="z-over relative overflow-hidden rounded-lg border border-charcoal lg:absolute lg:bottom-0 lg:left-[18%] lg:w-[34%]">
                <Image src={ASSETS.campaign.src} width={ASSETS.campaign.w} height={ASSETS.campaign.h} alt={t('Merch-ийн концепц: футболк, тоут цүнх, бэйж, наалт', 'Merch concept: T-shirt, tote bag, badge and stickers')} sizes="(min-width: 1024px) 34vw, 100vw" className="aspect-[3/2] w-full object-cover" />
                <ConceptLabel className="absolute top-3 left-3">{t('Merch · дүрслэл', 'Merch illustration')}</ConceptLabel>
              </Wipe>
            </div>
          </SignalStage>

          {!LIVE && <Reveal as="ul" stagger className="z-over mt-14 grid grid-cols-2 gap-x-6 gap-y-10 border-t border-charcoal pt-10 md:grid-cols-4" aria-label={t('Төлөвлөлтийн тоо (санал)', 'Planning figures (proposed)')}>
            {PLAN.map((m) => (
              <li key={m.l.en}>
                <p className="font-display text-[clamp(3.5rem,8vw,7rem)] leading-[0.85] font-extrabold tabular-nums">{m.v}</p>
                <p className="mt-3 text-sm font-semibold">{t(m.l)}</p>
                <p className="eyebrow mt-1 text-orange-ink">{t(m.t)}</p>
              </li>
            ))}
          </Reveal>}
        </div>
      </section>

      {/* ───────── 5 · THE JOURNEY — the day as one connected line ───────── */}
      {LIVE ? <section aria-labelledby="journey" className="relative overflow-clip border-t border-charcoal bg-paper"><div className={cx(WIDE, 'z-over relative py-16 lg:py-24')}><h2 id="journey" className="display-xl mb-10 text-[clamp(3rem,9vw,8rem)]">{t('Хөтөлбөр.', 'Programme.')}</h2><LiveProgrammePreview /><Reveal className="mt-10"><LinkArrow href="/schedule">{t('Дэлгэрэнгүй хуваарь', 'Full schedule')}</LinkArrow></Reveal></div></section> : <section aria-labelledby="journey" className="relative overflow-clip border-t border-charcoal bg-paper">
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <div className="z-over lg:col-span-7">
              <p className="eyebrow text-muted">04 — {t('Аялал', 'The journey')}</p>
              <Split as="h2" id="journey" lines={['08:00', '→ 20:00']} label={t('08:00-аас 20:00 хүртэл', '08:00 to 20:00')} className="display-xl mt-4 block text-[clamp(3.5rem,12vw,11rem)] leading-[0.84]" />
            </div>
            <div className="relative lg:col-span-5">
              <SignalStage pose="path" className="h-24 w-full sm:h-32 lg:h-40" />
              <div className="z-over mt-4 flex flex-wrap items-center gap-3">
                <StatusTag tone="pending">{t('Батлагдаагүй хуваарь', 'Schedule not approved')}</StatusTag>
                <StatusTag tone="neutral">{t('Хонолтгүй', 'No overnight')}</StatusTag>
              </div>
            </div>
          </div>

          <div className="z-over mt-12 bg-paper lg:mt-16">
            <DayRibbon />
            <div className="md:sr-only">
              <ScheduleTimeline items={SCHEDULE} dense />
            </div>
          </div>

          <Reveal className="z-over mt-14 border-t border-charcoal bg-paper pt-10 lg:mt-20">
            <JourneyRail />
          </Reveal>
          <Reveal className="z-over mt-10">
            <LinkArrow href="/schedule">{t('Дэлгэрэнгүй хуваарь', 'Full schedule')}</LinkArrow>
          </Reveal>
        </div>
      </section>}

      <section aria-labelledby="founders" className="relative border-t border-charcoal bg-cream">
        <div className={cx(WIDE, 'z-over grid gap-9 py-16 lg:grid-cols-12 lg:py-24')}>
          <div className="lg:col-span-5">
            <p className="eyebrow text-muted">ZEVQORA</p>
            <Split as="h2" id="founders" lines={['Үүсгэн', 'байгуулагчид']} className="display-xl mt-4 text-[clamp(2.8rem,6.5vw,6.75rem)] leading-[.86]" />
          </div>
          <Reveal as="ul" stagger className="divide-y divide-charcoal border-y border-charcoal lg:col-span-7">
            {[
              ['N', 'Nero', 'Үүсгэн байгуулагч, ерөнхий удирдагч'],
              ['Х', 'Хүслэн', 'Технологийн ахлагч'],
              ['Б', 'Бат-Очир', 'Маркетингийн ахлагч'],
            ].map(([initial, name, role]) => (
              <li key={name} className="flex items-center gap-5 py-4">
                <span aria-hidden className="grid size-12 shrink-0 place-items-center border border-charcoal bg-orange font-display text-3xl font-black">{initial}</span>
                <div><h3 className="font-display text-3xl font-black">{name}</h3><p className="text-sm font-semibold text-muted">{role}</p></div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ───────── 6 · THE NEXT SIGNAL — the rays come back together ───────── */}
      <section aria-labelledby="closing" className="on-dark relative overflow-clip bg-charcoal text-on-dark">
        <div className={cx(WIDE, 'relative grid min-h-[100svh] content-between gap-10 py-16 lg:py-24')}>
          <div className="relative">
            <SignalStage pose="mark" fallback={<MarkFallback />} className="ml-auto aspect-square w-[70vw] md:absolute md:top-0 md:right-0 md:w-[min(40vw,66svh)]" />
            <p className="eyebrow z-over mt-8 text-on-dark-muted md:mt-0">05 — {t('Дараагийн дохио', 'The next signal')}</p>
            <Split as="h2" id="closing" lines={lang === 'mn' ? ['Анхны', 'дугаарыг', 'бодит', 'болгоё.'] : ['Let’s', 'make', 'it real.']} className="display-xl z-over mt-5 block text-[clamp(4rem,15vw,15rem)] leading-[0.82]" />
          </div>

          <div className="z-over grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5">
              <EntryAction />
              <Link href={LIVE ? "/about" : "/about#proposal"} className="btn btn-lg border border-on-dark-muted text-on-dark hover:bg-charcoal-3">
                {LIVE ? t('Хакатоны тухай', 'About the event') : t('Төслийн санал', 'Proposal')}
              </Link>
            </div>
            <div id="partners" className="border-t border-on-dark-muted pt-4 lg:col-span-6 lg:col-start-7">
              <h3 className="font-display text-4xl font-black">{t('Хамтран ажиллах', 'Partner with us')}</h3>
              <p className="mt-2 max-w-lg text-on-dark-muted">{t('Танхим, тоног төхөөрөмж, менторын дэмжлэгээр Hack the Darkhan-ийн анхны дугаарыг хамт бүтээе.', 'Help build the first Hack the Darkhan with a venue, equipment or mentoring.')}</p>
              {LIVE && <ApprovedSponsors />}
            </div>
          </div>
        </div>
      </section>
      <TarvagaGuide />
    </div>
  );
}
