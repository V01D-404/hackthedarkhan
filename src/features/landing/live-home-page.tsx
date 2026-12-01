'use client';

import { ArrowUpRight, CalendarDays, Users, Lightbulb, Send } from 'lucide-react';
import Link from 'next/link';
import { Reveal, Split } from '@/components/motion/reveal';
import { MarkFallback, SignalCanvas, SignalStage } from '@/components/signal/signal';
import { EntryAction } from '@/features/landing/entry-action';
import { ApprovedSponsors } from '@/features/landing/approved-sponsors';
import { LiveEventFacts, LiveProgrammePreview, LiveTrackList } from '@/features/landing/published-event';
import { TarvagaGuide } from '@/features/guide/tarvaga-guide';
import { useLang } from '@/lib/i18n/lang';

const wrap = 'mx-auto w-full max-w-[1280px] px-5 sm:px-8 xl:px-10';

export function LiveHomePage() {
  const { t } = useLang();
  const steps = [
    { icon: Users, title: t('Багаа бүрдүүл', 'Form your team'), text: t('Бүртгүүлж, багаа нэг дор удирдана.', 'Register and manage your team.') },
    { icon: Lightbulb, title: t('Санаагаа бүтээ', 'Build your idea'), text: t('Чиглэлээ сонгож, төслөө хөгжүүлнэ.', 'Choose a track and develop your project.') },
    { icon: Send, title: t('Төслөө илгээ', 'Submit your project'), text: t('Бүтээл, нотолгоогоо платформоор илгээнэ.', 'Submit your build and evidence.') },
  ];

  return (
    <div className="relative">
      <SignalCanvas anchored />
      <section aria-labelledby="hero-title" className="relative overflow-clip bg-cream">
        <div className={wrap + ' grid items-center gap-8 py-12 sm:py-16 lg:min-h-[min(680px,85svh)] lg:grid-cols-[1.12fr_.88fr] lg:gap-12 lg:py-20'}>
          <div className="z-over min-w-0">
            <Reveal eager className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-orange-ink">
              <span aria-hidden className="size-2 rounded-full bg-orange" />{t('Үндэсний инновацын хакатон · 2027', 'National innovation hackathon · 2027')}
            </Reveal>
            <Split as="h1" id="hero-title" label="Hack the Darkhan 2027" lines={['Hack the', 'Darkhan']} className="display-xl block text-[clamp(4rem,14vw,10rem)] leading-[.84] tracking-[-0.025em] lg:text-[clamp(5rem,10vw,10rem)]" />
            <Reveal eager delay={100} className="mt-6">
              <p className="text-[clamp(1.4rem,4.5vw,2.1rem)] font-bold tracking-tight">{t('Бодит санаа. Бодит бүтээл.', 'Real ideas. Real builds.')}</p>
              <p className="mt-2 max-w-lg text-base leading-7 text-muted">{t('Дархан хотод санаагаа хөгжүүлж, бүтээлээ танилцуулах хакатон.', 'A hackathon in Darkhan to develop ideas and present what you build.')}</p>
            </Reveal>
            <Reveal eager delay={160} className="mt-7 flex flex-wrap gap-3">
              <EntryAction />
              <Link href="/about" className="btn btn-lg btn-outline">{t('Хакатоны тухай', 'About the event')} <ArrowUpRight className="size-4" aria-hidden /></Link>
            </Reveal>
            <div className="mt-7"><LiveEventFacts /></div>
          </div>
          <div className="relative mx-auto w-full max-w-[400px] min-w-0 lg:max-w-none">
            <div aria-hidden className="pointer-events-none absolute inset-[9%] rounded-full border border-line" />
            <div aria-hidden className="pointer-events-none absolute inset-[19%] rounded-full border border-line" />
            <SignalStage pose="mark" fallback={<MarkFallback />} className="relative mx-auto aspect-square w-[min(72vw,360px)] lg:w-full lg:max-w-[520px]" />
          </div>
        </div>
      </section>
      <section aria-labelledby="journey" className="z-over border-y border-line bg-paper">
        <div className={wrap + ' py-12 lg:py-16'}>
          <Reveal><h2 id="journey" className="text-2xl font-bold tracking-tight sm:text-3xl">{t('Хэрхэн оролцох вэ?', 'How to participate')}</h2></Reveal>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {steps.map(({icon: Icon, title, text}, i) => (
              <Reveal key={i} delay={i*60} className="rounded-lg border border-line bg-paper p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between"><span className="grid size-11 place-items-center rounded-md bg-orange-soft text-orange-ink"><Icon className="size-5" aria-hidden /></span><span aria-hidden className="font-mono text-sm text-muted">0{i+1}</span></div>
                <h3 className="text-lg font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted">{text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <section aria-labelledby="tracks" className="z-over bg-cream">
        <div className={wrap + ' py-12 lg:py-16'}>
          <Reveal className="mb-6 flex flex-wrap items-center justify-between gap-3"><h2 id="tracks" className="text-2xl font-bold tracking-tight sm:text-3xl">{t('Бүтээх чиглэлүүд', 'Build tracks')}</h2><Link href="/tracks" className="btn btn-ghost">{t('Бүх чиглэл', 'All tracks')} <ArrowUpRight className="size-4" aria-hidden /></Link></Reveal>
          <LiveTrackList />
        </div>
      </section>
      <section aria-labelledby="programme" className="z-over border-y border-line bg-paper">
        <div className={wrap + ' grid gap-6 py-12 lg:grid-cols-[.75fr_1.25fr] lg:gap-12 lg:py-16'}>
          <Reveal><CalendarDays className="mb-4 size-7 text-orange-ink" aria-hidden /><h2 id="programme" className="text-2xl font-bold tracking-tight sm:text-3xl">{t('Хөтөлбөр', 'Programme')}</h2><Link href="/schedule" className="btn btn-outline mt-5">{t('Дэлгэрэнгүй хуваарь', 'Full schedule')} <ArrowUpRight className="size-4" aria-hidden /></Link></Reveal>
          <LiveProgrammePreview />
        </div>
      </section>
      <section aria-labelledby="founders" className="z-over bg-cream">
        <div className={wrap + ' py-12 lg:py-16'}>
          <Reveal className="mb-6"><p className="mb-2 text-sm font-semibold text-muted">ZEVQORA</p><h2 id="founders" className="text-2xl font-bold tracking-tight sm:text-3xl">{t('Үүсгэн байгуулагчид', 'Founders')}</h2></Reveal>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['N', 'Nero', t('Үүсгэн байгуулагч, ерөнхий удирдагч', 'Founder, executive lead')],
              ['Х', 'Хүслэн', t('Технологийн ахлагч', 'Technology lead')],
              ['Б', 'Бат-Очир', t('Маркетингийн ахлагч', 'Marketing lead')],
            ].map(([initial, name, role]) => (
              <div key={name} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-paper p-4"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-md bg-orange-soft text-lg font-bold text-orange-ink">{initial}</span><div className="min-w-0"><h3 className="font-bold">{name}</h3><p className="text-sm leading-5 text-muted">{role}</p></div></div>
            ))}
          </div>
        </div>
      </section>
      <section id="partners" aria-labelledby="partners-title" className="on-dark z-over bg-charcoal text-on-dark">
        <div className={wrap + ' grid items-center gap-8 py-12 lg:grid-cols-2 lg:py-16'}>
          <Reveal><h2 id="partners-title" className="text-3xl font-bold tracking-tight">{t('Хамтран ажиллах', 'Partner with us')}</h2><p className="mt-3 max-w-lg text-on-dark-muted">{t('Танхим, тоног төхөөрөмж, менторын дэмжлэгээр анхны дугаарыг хамт бүтээе.', 'Help build the first edition with a venue, equipment or mentoring.')}</p><ApprovedSponsors /></Reveal>
          <div className="flex flex-wrap gap-3 lg:justify-end"><EntryAction /><Link href="/faq" className="btn border border-on-dark-muted text-on-dark hover:bg-charcoal-3">{t('Түгээмэл асуулт', 'FAQ')}</Link></div>
        </div>
      </section>
      <TarvagaGuide />
    </div>
  );
}
