'use client';

// ABOUT — the assembled mark opens the page; the middle sections cover the canvas; the rays return in the
// closing band. Order: who we are → mission → why Darkhan → inclusion → the core.
import { Reveal } from '@/components/motion/reveal';
import { COVER, NextPage, PageHero, SceneHead, WIDE } from '@/components/public/page-kit';
import { MarkFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { cx } from '@/components/ui/primitives';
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

const INCLUSION = [
  [l('Сурагчдад', 'For school students'), l('Оролцох насны нөхцөлийг эцсийн дүрэмтэй хамт нийтэлнэ.', 'Age requirements will be published with the final rules.')],
  [l('Оролцох сургуулиуд', 'Eligible schools'), l('Оролцох сургуулийн жагсаалтыг тусад нь нийтэлнэ. Арга хэмжээ болох сургууль нь оролцох эрхийн жагсаалт биш.', 'Eligible schools will be listed separately. The host school does not determine eligibility.')],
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
          `HACK THE DARKHAN бол ${EVENT.organizer}-ийн санаачилсан, сурагчдад зориулсан, танхимаар зохион байгуулах нэг өдрийн инновацын хакатон. Дархан-Уул аймгийн ЕБС-ийн 31 дүгээр сургуульд сурагчдад зориулсан 100 суудалтай.`,
          `HACK THE DARKHAN is a one-day, onsite innovation hackathon for school students, initiated by ${EVENT.organizer}. There are 100 student seats at Darkhan-Uul School No. 31.`,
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

      <NextPage href="/tracks" label={t('Чиглэлүүд', 'Tracks')} kicker="B" />
    </div>
  );
}
