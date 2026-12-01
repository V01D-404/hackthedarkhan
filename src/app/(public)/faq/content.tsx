'use client';

// FAQ — one compact accordion. Each answer still says whether it is decided, proposed or pending,
// because nothing about the event may be presented as more certain than it is.
import Link from 'next/link';
import { NextPage, PageHero } from '@/components/public/page-kit';
import { FAQ, statusTone } from '@/components/public/sections';
import { Reveal } from '@/components/motion/reveal';
import { SignalCanvas, SignalStage } from '@/components/signal/signal';
import { StatusTag } from '@/components/ui/primitives';
import { LIVE } from '@/lib/app-mode';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { useLang } from '@/lib/i18n/lang';

export function FaqContent() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  return (
    <div className="relative">
      <SignalCanvas anchored />

      <PageHero
        title={t('Түгээмэл асуулт', 'Frequently asked questions')}
        lede={t('Оролцох, баг, бүтээл, аюулгүй байдлын талаарх гол хариултууд.', 'The key answers about taking part, teams, builds and safety.')}
        stage={<SignalStage pose="frame" className="pointer-events-none absolute inset-y-0 right-0 left-[62%]" />}
      />

      <section aria-label={t('Асуулт, хариулт', 'Questions and answers')} className="z-over relative bg-cream">
        <div className="wrap py-12 lg:py-16">
          <Reveal className="surface mx-auto max-w-3xl divide-y divide-line px-5 sm:px-7">
            {FAQ.map((f) => {
              const st = statusTone(f.status);
              return (
                <details key={f.q.en} className="group">
                  <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-4 transition-colors hover:text-orange-ink">
                    <span className="text-[1.0625rem] leading-6 font-semibold tracking-[-0.01em]">{t(f.q)}</span>
                    <span aria-hidden className="acc-mark text-muted group-open:text-orange-ink" />
                  </summary>
                  <div className="answer pr-8 pb-5">
                    <p className="leading-7 text-muted">{t(f.a)}</p>
                    <StatusTag tone={st.tone} className="mt-3">
                      {t(st.label)}
                    </StatusTag>
                  </div>
                </details>
              );
            })}
          </Reveal>
          <p className="mx-auto mt-6 max-w-3xl text-sm text-muted">
            {t('Хариултаа олсонгүй юу?', 'Did not find your answer?')}{' '}
            <Link href="/about" className="link-underline font-semibold text-charcoal">
              {t('Хакатоны тухай', 'About the event')}
            </Link>
          </p>
        </div>
      </section>

      <NextPage href={entry.href} label={LIVE ? entry.label : 'Demo'} />
    </div>
  );
}
