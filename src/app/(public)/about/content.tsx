'use client';

// ABOUT — the assembled mark opens the page; the middle sections cover the canvas; the rays return in the
// closing band. Order: who we are → mission → why Darkhan → inclusion → the core → the proposal.
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { ASSETS } from '@/components/brand/assets';
import { ConceptLabel } from '@/components/brand/brand';
import { Reveal, Wipe } from '@/components/motion/reveal';
import { COVER, NextPage, PageHero, SceneHead, WIDE } from '@/components/public/page-kit';
import { MarkFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx, StatusTag } from '@/components/ui/primitives';
import { EVENT } from '@/lib/demo/config';
import { LIVE } from '@/lib/app-mode';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

// Darkhan figures: HTD_HANDOFF/02_RESEARCH/RESEARCH_MN.md §1 (sources R01–R02 in SOURCE_REGISTER.md).
const DARKHAN = [
  { v: '28,315', l: l('ЕБС-ийн суралцагч', 'Secondary-school students'), s: l('Дархан сум, 2025–26 (R01)', 'Darkhan soum, 2025–26 (R01)') },
  { v: '26', l: l('Ерөнхий боловсролын сургууль', 'General education schools'), s: l('Дархан-Уул аймгийн тайлан (R02)', 'Darkhan-Uul province report (R02)') },
  { v: '5,479', l: l('Ахлах ангийн сурагч', 'Upper-grade students'), s: l('Дархан сум, 2025–26 (R01)', 'Darkhan soum, 2025–26 (R01)') },
];

const CORE = [
  { name: 'Nero', now: l('Чиглэл, түншлэл, илтгэл ба нотолгоо, платформын бүтээгдэхүүн эзэмшигч', 'Direction, partnerships, pitch and evidence; platform product owner') },
  { name: 'Khuslen', now: l('Платформын хөгжүүлэлт, техникийн дэд бүтэц ба найдвартай ажиллагаа', 'Platform engineering, infrastructure and reliability') },
  { name: 'Batochir', now: l('Илтгэл, маркетинг, оролцогч татах төлөвлөгөөнд туслах', 'Supports the pitch, marketing and participant outreach plan') },
];

const ASKS = [
  { t: l('Албан ёсны дэмжлэг', 'Official support'), d: l('Зарчмын дэмжлэг, байгууллага хоорондын уялдаа, бичгээр өгөх дараагийн алхам.', 'Support in principle, coordination between institutions and a written next step.') },
  { t: l('Танхим', 'Venue'), d: l('Хүчин чадал, аюулгүй байдал, тоног төхөөрөмжийн зээлийн журамтай орчин.', 'A space with the right capacity, safety and an equipment-loan procedure.') },
  { t: l('Боловсролын байгууллагууд', 'Education institutions'), d: l('ЕБС, их сургууль, коллежид сайн дурын урилга түгээх — албадлагагүй.', 'Share a voluntary invitation with schools, universities and colleges — never mandatory.') },
  { t: l('Ивээн тэтгэгчтэй холбох', 'Sponsor introductions'), d: l('Санхүүжилт, тоног төхөөрөмж, merch, шагнал — бэлэн эсвэл in-kind.', 'Funding, equipment, merch and prizes — cash or in-kind.') },
];

const INCLUSION = [
  [l('Бүх насныханд', 'For all ages'), l('Junior (13-аас доош), Youth (13–17), Open (18+) — насны бүлгийн дүрэм батлагдана.', 'Junior (under 13), Youth (13–17), Open (18+) — age-band rules to be approved.')],
  [l('Бусад аймгаас', 'From other provinces'), l('Дарханы сургуулиас гадна нээлттэй суудал нөөцлөх санал.', 'A proposal to reserve open seats beyond Darkhan schools.')],
  [l('Анх оролцогчдод', 'For first-timers'), l('Баг бүрдүүлэх тусламж, ментор, ойлгомжтой дүрэм.', 'Help forming teams, mentors and clear rules.')],
  [l('Хүүхэд хамгаалал', 'Child safeguarding'), l('Насанд хүрсэн хариуцагч, асран хамгаалагчийн зөвшөөрөл, аюулгүй тарах журам.', 'Responsible adults, guardian consent and a safe dismissal procedure.')],
] as const;

const num = (i: number) => String(i + 1).padStart(2, '0');

export function AboutContent() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        index="A"
        eyebrow={t('Тухай', 'About')}
        title={t('Дарханаас эхлэх бүтээгчдийн хөдөлгөөн.', 'A makers’ movement that starts in Darkhan.')}
        lede={t(
          `HACK THE DARKHAN бол ${EVENT.organizer}-ийн санаачилсан, Монгол даяар нээлттэй, 100% танхимын нэг өдрийн инновацын хакатон. Анхны дугаараа жижиг ч чанартай — 50–80 builder-тэй хийхийг зорьж байна.`,
          `HACK THE DARKHAN is a one-day, 100% onsite innovation hackathon initiated by ${EVENT.organizer} and open to all of Mongolia. The first edition aims to be small but high quality — 50–80 builders.`,
        )}
        size="text-[14vw] md:text-[clamp(3rem,min(8.6vw,17svh),8.75rem)]"
        stage={<SignalStage pose="mark" fallback={<MarkFallback />} className="absolute top-12 -right-[6vw] aspect-square w-[58vw] md:top-[9%] md:right-0 md:w-[min(30vw,54svh)]" />}
      >
        <dl className="grid grid-cols-2 border-y border-charcoal bg-cream/70">
          <div className="px-3 py-4">
            <dt className="eyebrow text-muted">{t('Санаачлагч', 'Initiated by')}</dt>
            <dd className="font-display mt-1 text-2xl leading-none font-extrabold uppercase sm:text-3xl">{EVENT.organizer}</dd>
          </div>
          <div className="border-l border-charcoal px-3 py-4">
            <dt className="eyebrow text-muted">{t('Төлөв', 'Status')}</dt>
            <dd className="font-display mt-1 text-2xl leading-none font-extrabold uppercase sm:text-3xl">{LIVE ? entry.status : t('Зөвшөөрлийн өмнө', 'Pre-approval')}</dd>
          </div>
        </dl>
      </PageHero>

      {/* 01 · Mission */}
      <section aria-labelledby="mission-h" className={cx(COVER, 'border-b border-charcoal')}>
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <SceneHead index="01" eyebrow={t('Эрхэм зорилго', 'Mission')} id="mission-h" title={t('Санааг бүтээл болгох өдөр.', 'A day to turn ideas into builds.')} size="text-[clamp(3rem,10vw,10rem)]" />
          <Reveal stagger className="mt-12 grid gap-8 border-t border-charcoal pt-8 lg:mt-16 lg:grid-cols-12">
            <p className="text-xl leading-8 font-medium lg:col-span-5">
              {t(
                'Сурагч, оюутан, бүтээгчид ихэвчлэн санаагаа хэрэгжүүлэх орчин, баг, тоног төхөөрөмжгүй байдаг. Бид нэг өдрийн дотор тэдгээрийг нэг дор цуглуулж, бодит прототип гаргах боломж олгохыг зорьж байна.',
                'Students and makers often lack the space, team and equipment to build their ideas. We want to bring all of that together for one day and give them the chance to produce a real prototype.',
              )}
            </p>
            <p className="text-[1.0625rem] leading-8 text-muted lg:col-span-4">
              {t(
                'Програмчлал, AI, инженерчлэл, шинэ бүтээл, стартап, бүтээлч шийдэл — бүгд адил эрхтэй. Онлайн уралдааны төрөл байхгүй: хүмүүс нэг танхимд уулзаж, хамтдаа бүтээнэ.',
                'Programming, AI, engineering, inventions, startups and creative solutions all have equal standing. There is no online category: people meet in one hall and build together.',
              )}
            </p>
            <p className="border-l-4 border-orange pl-4 text-base leading-7 lg:col-span-3">
              <span className="eyebrow mb-2 block text-orange-ink">{t('Шударгаар', 'Honestly')}</span>
              {t(
                'Урт хугацаанд Монголын хамгийн том hackathon болох хүсэл бий. Гэхдээ үүнийг баталгаажсан ирцгүйгээр баримт гэж зарлахгүй.',
                'In the long run we hope to become Mongolia’s largest hackathon. But we will not claim that as fact without confirmed attendance.',
              )}
            </p>
          </Reveal>
        </div>
      </section>

      {/* 02 · Why Darkhan */}
      <section aria-labelledby="why-h" className="on-dark z-over bg-charcoal text-on-dark">
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <SceneHead dark index="02" eyebrow={t('Яагаад Дархан', 'Why Darkhan')} id="why-h" title={t('Тодорхой орон нутгийн боломж.', 'A clear local opportunity.')} className="lg:col-span-7" />
            <p className="text-[1.0625rem] leading-8 text-on-dark-muted lg:col-span-4 lg:col-start-9">
              {t(
                'Дархан бол сургууль, коллеж олонтой, Улаанбаатараас ойр, улсын хэмжээнд урилга түгээхэд тохиромжтой хот. Тоо нь боломжийн хэмжээг харуулна — бүртгүүлэх оролцогчийн тоо биш.',
                'Darkhan has many schools and colleges, is close to Ulaanbaatar and is well placed for a national invitation. The figures show the size of the opportunity — not a count of registrations.',
              )}
            </p>
          </div>
          <Reveal as="dl" stagger className="mt-14 grid gap-x-8 gap-y-12 md:grid-cols-3 lg:mt-20">
            {DARKHAN.map((d) => (
              <div key={d.l.en} className="border-t-2 border-orange pt-5">
                <dt className="text-lg font-semibold">{t(d.l)}</dt>
                <dd className="font-display mt-3 text-[clamp(4.5rem,10vw,9.5rem)] leading-[0.8] font-extrabold tabular-nums">{d.v}</dd>
                <dd className="mt-4 font-mono text-xs text-on-dark-muted">{t(d.s)}</dd>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 03 · Inclusion */}
      <section aria-labelledby="incl-h" className={cx(COVER, 'border-b border-charcoal')}>
        <div className={cx(WIDE, 'grid gap-12 py-20 lg:grid-cols-12 lg:py-28')}>
          <SceneHead index="03" eyebrow={t('Хүртээмж', 'Inclusion')} id="incl-h" title={t('Хэнийг ч орхихгүй.', 'Nobody left out.')} className="lg:sticky lg:top-28 lg:col-span-5 lg:self-start" />
          <Reveal as="ol" stagger className="rows border-t border-charcoal lg:col-span-7">
            {INCLUSION.map(([title, d], i) => (
              <li key={title.en} className="row grid grid-cols-[3rem_1fr] gap-x-4 border-b border-charcoal py-6 sm:grid-cols-[4.5rem_1fr] lg:py-8">
                <span className="font-mono text-sm font-semibold text-muted tabular-nums">{num(i)}</span>
                <div>
                  <h3 className="font-display text-[clamp(1.9rem,3.6vw,3.25rem)] leading-[0.92] font-extrabold uppercase">{t(title)}</h3>
                  <p className="mt-3 max-w-xl text-[1.0625rem] leading-7 text-muted">{t(d)}</p>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 04 · Organizing core */}
      <section aria-labelledby="team-h" className={cx(COVER, 'border-b border-charcoal bg-paper')}>
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <SceneHead index="04" eyebrow={t('Зохион байгуулах цөм', 'Organizing core')} id="team-h" title={t('Одоо гурав. Зөвшөөрлийн дараа илүү.', 'Three now. More after approval.')} className="lg:col-span-7" />
            <p className="text-[1.0625rem] leading-8 text-muted lg:col-span-4 lg:col-start-9">
              {t(
                'Үүсгэн байгуулагчид платформ, судалгаа, түншлэл болон зохион байгуулалтыг хариуцна. Үйл ажиллагааны баг, сайн дурынхан албан ёсны зөвшөөрлийн дараа ажиллана. Зохион байгуулагчид шагналын төлөө өрсөлдөхгүй.',
                'The founders lead the platform, research, partnerships and operations. The operations team and volunteers start after official approval. Organizers do not compete for prizes.',
              )}
            </p>
          </div>
          <Reveal as="ul" stagger className="rows mt-12 border-t border-charcoal lg:mt-16">
            {CORE.map((c, i) => (
              <li key={c.name} className="row grid items-baseline gap-x-8 gap-y-2 border-b border-charcoal py-6 lg:grid-cols-12 lg:py-7">
                <p className="font-display text-[clamp(3.5rem,10vw,9rem)] leading-[0.82] font-extrabold uppercase lg:col-span-7">
                  <span className="mr-4 align-top font-mono text-sm font-semibold tracking-normal text-muted">{num(i)}</span>
                  {c.name}
                </p>
                <div className="lg:col-span-5">
                  <p className="eyebrow text-muted">{t('Зөвшөөрлийн өмнөх үүрэг', 'Pre-approval role')}</p>
                  <p className="mt-1 text-[1.0625rem] leading-7">{t(c.now)}</p>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 05 · Proposal */}
      <section id="proposal" aria-labelledby="proposal-h" className={cx(COVER, 'scroll-mt-24')}>
        <div className={cx(WIDE, 'py-20 lg:py-28')}>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <SceneHead index="05" eyebrow={t('Төслийн санал', 'Proposal')} id="proposal-h" title={t('Бидэнд хэрэгтэй дэмжлэг.', 'The support we need.')} className="lg:col-span-7" />
            <p className="text-[1.0625rem] leading-8 text-muted lg:col-span-4 lg:col-start-9">
              {t(
                'Танхим, санхүүжилт, тоног төхөөрөмж болон хүүхэд хамгааллын нөхцөлийг баталгаажуулахын тулд түнш байгууллагуудтай хамтран ажиллана. Батлагдсан мэдээллийг албан ёсны платформоор нийтэлнэ.',
                'We work with partners to confirm the venue, funding, equipment and safeguarding arrangements. Approved information will be published through the official platform.',
              )}
            </p>
          </div>

          <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Reveal as="ol" stagger className="rows border-t border-charcoal">
                {ASKS.map((a, i) => (
                  <li key={a.t.en} className="row grid grid-cols-[3rem_1fr] gap-x-4 border-b border-charcoal py-6 sm:grid-cols-[4.5rem_1fr]">
                    <span className="font-display text-4xl leading-none font-extrabold text-orange-ink tabular-nums">{i + 1}</span>
                    <div>
                      <h3 className="font-display text-[clamp(1.75rem,3vw,2.75rem)] leading-[0.92] font-extrabold uppercase">{t(a.t)}</h3>
                      <p className="mt-2 max-w-xl leading-7 text-muted">{t(a.d)}</p>
                    </div>
                  </li>
                ))}
              </Reveal>

              <Reveal className="mt-10 grid gap-x-8 gap-y-4 border-y border-charcoal py-6 sm:grid-cols-[auto_1fr] sm:items-center">
                <p className="font-display text-[clamp(3.5rem,8vw,6.5rem)] leading-[0.8] font-extrabold tabular-nums">
                  ≈10.3<span className="ml-2 text-[0.4em]">{t('сая ₮', 'M ₮')}</span>
                </p>
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="font-bold">{t('80 builder-ийн жишиг төсөв', 'Benchmark budget for 80 builders')}</p>
                    <StatusTag tone="pending">{t('Тооцоо · үнийн санал биш', 'Estimate · not a quote')}</StatusTag>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {t(
                      'Ойролцоогоор 10.3 сая ₮ (шагналын сан 2 сая ₮-ийг оруулаад), хандивласан танхим, зорчих зардалгүй гэсэн таамаглалтай. Бодит үнийн санал, гэрээ, зөвшөөрөл эцсийн дүнг тодорхойлно.',
                      'About ₮10.3 million (including a ₮2 million prize fund), assuming a donated venue and no travel costs. Real quotes, contracts and approvals will set the final figure.',
                    )}
                  </p>
                </div>
              </Reveal>

              <Link href={entry.href} className="btn btn-lg btn-primary mt-8">
                {LIVE ? t('Платформд нэвтрэх', 'Open platform') : t('Ажиллаж буй demo үзэх', 'See the working demo')} <ArrowRight className="size-5" aria-hidden />
              </Link>
            </div>

            <figure className="self-start lg:sticky lg:top-24 lg:col-span-5">
              <Wipe className="relative overflow-hidden rounded-lg border border-charcoal bg-paper">
                <Image
                  src={ASSETS.proposal.src}
                  width={ASSETS.proposal.w}
                  height={ASSETS.proposal.h}
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  alt={t(
                    'HACK THE DARKHAN нэг хуудас төслийн саналын постер: зорилго, чиглэл, платформ, хэрэгжүүлэх дараалал, хүсэх дэмжлэг',
                    'HACK THE DARKHAN one-page proposal poster: mission, tracks, platform, delivery sequence and support requested',
                  )}
                  className="h-auto w-full"
                />
                <ConceptLabel className="absolute top-4 left-4">{t('Нэг хуудас санал · концепц', 'One-page proposal · concept')}</ConceptLabel>
              </Wipe>
              <figcaption className="mt-3 text-xs leading-5 text-muted">
                {t('Постер дээрх огноо, тоо нь урьдчилсан. Платформын зураг хэрэгжсэн UI биш.', 'Dates and figures on the poster are preliminary. The platform image is not the implemented UI.')}
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <NextPage href="/tracks" label={t('Чиглэлүүд', 'Tracks')} kicker="B" />
    </div>
  );
}
