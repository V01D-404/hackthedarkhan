'use client';

// HOME (live). Eight short sections: hero, essential facts, how to take part, tracks, programme,
// organizers and confirmed partners, a closing call to action, footer. The three-ray mark assembles
// in the hero (WebGL, with the supplied PNG as the still version) and once more at the end.
// Date, venue, registration status, tracks, programme and partners all come from the server.
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Reveal, Split } from '@/components/motion/reveal';
import { AssembleMark, MarkFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { ApprovedSponsors } from '@/features/landing/approved-sponsors';
import { EntryAction, useRegistrationEntry } from '@/features/landing/entry-action';
import { LiveEventFacts, LiveProgramme, LiveTrackList } from '@/features/landing/published-event';
import { TarvagaGuide } from '@/features/guide/tarvaga-guide';
import { useLang } from '@/lib/i18n/lang';

function SectionHead({ id, title, href, more }: { id: string; title: string; href?: string; more?: string }) {
  return (
    <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h2 id={id} className="h-section">
        {title}
      </h2>
      {href && (
        <Link href={href} className="link-underline inline-flex min-h-11 items-center gap-1 text-[0.9375rem] font-semibold">
          {more} <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      )}
    </Reveal>
  );
}

export function LiveHomePage() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  const steps = [
    { title: t('Бүртгүүл', 'Register'), text: t('Бүртгэл үүсгээд хакатоны маягтаа бөглөнө.', 'Create an account and fill in the event form.') },
    { title: t('Багаа бүрдүүл', 'Form a team'), text: t('4 хүртэл гишүүнтэй багт нэгдэнэ, эсвэл шинээр үүсгэнэ.', 'Join or start a team of up to four.') },
    { title: t('Бүтээж, илгээ', 'Build and submit'), text: t('Чиглэлээ сонгож, бүтээлээ платформоор илгээнэ.', 'Pick a track and submit what you build.') },
  ];
  const team = [
    ['Nero', t('Үүсгэн байгуулагч, ерөнхий удирдагч', 'Founder, executive lead')],
    ['Хүслэн', t('Технологийн ахлагч', 'Technology lead')],
    ['Бат-Очир', t('Маркетингийн ахлагч', 'Marketing lead')],
  ];

  return (
    <div className="relative">
      <SignalCanvas anchored />

      {/* 1 — Hero */}
      <section aria-labelledby="hero-title" className="relative overflow-clip">
        <div className="wrap grid items-center gap-6 pt-8 pb-10 sm:pt-12 lg:min-h-[min(40rem,calc(100svh-4rem))] lg:grid-cols-[1.1fr_.9fr] lg:gap-10 lg:py-14">
          <div className="z-over order-2 min-w-0 lg:order-1">
            <Reveal eager y={10} className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-paper py-1.5 pr-3.5 pl-3 text-[0.8125rem] font-medium">
              <span aria-hidden className="size-2 rounded-full bg-orange" />
              {entry.status}
            </Reveal>
            <Split
              as="h1"
              id="hero-title"
              label="Hack the Darkhan 2027"
              lines={['Hack the', 'Darkhan 2027']}
              stagger={110}
              className="display-xl block text-[clamp(3.25rem,13.5vw,5.25rem)] leading-[0.88] lg:text-[clamp(4.5rem,7.4vw,6.75rem)]"
            />
            <Reveal eager delay={220} y={14} className="mt-6">
              <p className="text-[clamp(1.25rem,1rem+1.1vw,1.75rem)] leading-tight font-semibold tracking-[-0.02em]">
                <span>{t('Бодит санаа.', 'Real ideas.')}</span> <span className="text-orange-ink">{t('Бодит бүтээл.', 'Real builds.')}</span>
              </p>
              <p className="mt-3 max-w-md text-[1.0625rem] leading-7 text-muted">{t('Дарханд нэг өдөр цуглаж, багаараа санаагаа бодит бүтээл болгох хакатон.', 'One day in Darkhan to turn an idea into something real, as a team.')}</p>
            </Reveal>
            <Reveal eager delay={320} y={14} className="mt-7 flex flex-wrap gap-2.5">
              <EntryAction />
              <Link href="/about" className="btn btn-lg btn-outline">
                {t('Хакатоны тухай', 'About the event')}
              </Link>
            </Reveal>
          </div>
          <div className="relative order-1 mx-auto w-[min(58vw,15rem)] min-w-0 lg:order-2 lg:w-full lg:max-w-[30rem]">
            <div aria-hidden className="hero-ring pointer-events-none absolute inset-[-4%] rounded-full border border-line" style={{ '--i': 1 } as CSSProperties} />
            <div aria-hidden className="hero-ring pointer-events-none absolute inset-[12%] rounded-full border border-line" style={{ '--i': 0 } as CSSProperties} />
            <SignalStage pose="mark" fallback={<MarkFallback />} className="relative aspect-square w-full" />
          </div>
        </div>
      </section>

      {/* 2 — Essential information (server data) */}
      <section aria-label={t('Гол мэдээлэл', 'Essential information')} className="z-over relative">
        <div className="wrap pb-14 lg:pb-20">
          <Reveal eager delay={420} y={14}>
            <LiveEventFacts />
          </Reveal>
        </div>
      </section>

      {/* 3 — How to participate */}
      <section aria-labelledby="journey" className="z-over relative border-t border-line bg-paper">
        <div className="wrap py-14 lg:py-20">
          <SectionHead id="journey" title={t('Хэрхэн оролцох вэ?', 'How to participate')} />
          <Reveal as="ol" stagger className="grid gap-8 md:grid-cols-3 md:gap-6">
            {steps.map((step, i) => (
              <li key={step.title} className="relative">
                {i < steps.length - 1 && <span aria-hidden className="step-line grow-x hidden md:block" style={{ '--i': i * 2 } as CSSProperties} />}
                <span aria-hidden className="relative grid size-11 place-items-center rounded-full border border-line-strong bg-paper font-semibold tabular-nums">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold tracking-[-0.015em]">{step.title}</h3>
                <p className="mt-1 max-w-xs text-[0.9375rem] leading-6 text-muted">{step.text}</p>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 4 — Tracks */}
      <section aria-labelledby="tracks" className="z-over relative border-t border-line bg-cream">
        <div className="wrap py-14 lg:py-20">
          <SectionHead id="tracks" title={t('Чиглэлүүд', 'Tracks')} href="/tracks" more={t('Дэлгэрэнгүй', 'Details')} />
          <LiveTrackList />
        </div>
      </section>

      {/* 5 — Programme preview */}
      <section aria-labelledby="programme" className="z-over relative border-t border-line bg-paper">
        <div className="wrap py-14 lg:py-20">
          <SectionHead id="programme" title={t('Хөтөлбөр', 'Programme')} href="/schedule" more={t('Бүтэн хуваарь', 'Full schedule')} />
          <div className="max-w-3xl">
            <LiveProgramme limit={5} />
          </div>
        </div>
      </section>

      {/* 6 — Organizers and confirmed partners */}
      <section id="partners" aria-labelledby="org-title" className="z-over relative border-t border-line bg-cream">
        <div className="wrap py-14 lg:py-20">
          <SectionHead id="org-title" title={t('Зохион байгуулагчид', 'Organizers')} />
          <div className="grid gap-10 lg:grid-cols-[1.15fr_.85fr]">
            <div>
              <p className="max-w-lg text-[1.0625rem] leading-7 text-muted">
                <strong className="font-semibold text-charcoal">ZEVQORA</strong> — {t('хакатоныг санаачлан зохион байгуулж буй бие даасан сурагчдын баг.', 'the independent student team initiating and organizing the hackathon.')}
              </p>
              <Reveal as="ul" stagger className="mt-6 divide-y divide-line border-y border-line">
                {team.map(([name, role]) => (
                  <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-3.5">
                    <span className="font-semibold">{name}</span>
                    <span className="text-sm text-muted">{role}</span>
                  </li>
                ))}
              </Reveal>
            </div>
            <div className="space-y-6">
              <ApprovedSponsors />
              <div className="surface p-6">
                <h3 className="h-card">{t('Хамтран ажиллах', 'Partner with us')}</h3>
                <p className="mt-1.5 text-[0.9375rem] leading-6 text-muted">{t('Танхим, тоног төхөөрөмж, менторын дэмжлэгээр анхны дугаарыг хамт бүтээе.', 'Help build the first edition with a venue, equipment or mentoring.')}</p>
                <Link href="/about#partner" className="btn btn-sm btn-outline mt-4">
                  {t('Дэлгэрэнгүй', 'Learn more')} <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7 — Final call to action */}
      <section aria-labelledby="cta-title" className="on-dark z-over relative overflow-clip bg-charcoal text-on-dark">
        <div className="wrap grid items-center gap-8 py-14 sm:grid-cols-[1fr_auto] lg:py-20">
          <div>
            <h2 id="cta-title" className="h-section max-w-xl">
              {t('Санаагаа бодит бүтээл болго.', 'Turn your idea into something real.')}
            </h2>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link href={entry.href} className="btn btn-lg btn-primary">
                {entry.label} <ArrowRight className="size-5" aria-hidden />
              </Link>
              <Link href="/faq" className="btn btn-lg btn-outline">
                {t('Түгээмэл асуулт', 'FAQ')}
              </Link>
            </div>
          </div>
          <AssembleMark className="hidden size-40 sm:block lg:size-52" />
        </div>
      </section>

      <TarvagaGuide />
    </div>
  );
}
