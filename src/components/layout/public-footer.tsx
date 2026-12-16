'use client';

import Link from 'next/link';
import { BrandMark } from '@/components/brand/brand';
import { LIVE } from '@/lib/app-mode';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { EVENT } from '@/lib/demo/config';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const EVENT_LINKS = [
  ['/about', l('Тухай', 'About')],
  ['/tracks', l('Чиглэлүүд', 'Tracks')],
  ['/schedule', l('Хуваарь', 'Schedule')],
  ['/faq', l('Түгээмэл асуулт', 'FAQ')],
  ['/tutorials', l('Заавар', 'Tutorials')],
] as const;

const DEMO_LINKS = [
  ['/demo', l('Demo төв', 'Demo hub')],
  ['/apply', l('Бүртгэлийн загвар', 'Application mock-up')],
  ['/projects', l('Төслийн галерей', 'Project gallery')],
  ['/organizer', l('Зохион байгуулагч', 'Organizer')],
] as const;

export function PublicFooter() {
  const { t } = useLang();
  const entry = useRegistrationEntry();
  return (
    <footer className="on-dark relative z-[3] bg-charcoal text-on-dark">
      <div className="mx-auto max-w-[1280px] px-4 pt-14 pb-10 md:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3">
              <BrandMark size={44} />
              <p className="font-display text-3xl leading-[0.85] font-extrabold uppercase">
                Hack the
                <br />
                Darkhan
              </p>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-6 text-on-dark-muted">
              {t('Зохион байгуулагч', 'Organizer')}: <strong className="text-on-dark">{EVENT.organizer}</strong> — {t(EVENT.organizerNote).toLowerCase()}.
            </p>

          </div>
          <nav aria-label={t('Хөлийн цэс', 'Footer menu')} className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3 lg:col-span-4">
            <div>
              <p className="eyebrow mb-3 text-on-dark-muted">{t('Эвент', 'Event')}</p>
              <ul className="space-y-1">
                {EVENT_LINKS.map(([h, label]) => (
                  <li key={h}>
                    <Link className="inline-flex min-h-9 items-center hover:text-orange" href={h}>
                      {t(label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="eyebrow mb-3 text-on-dark-muted">{LIVE ? 'Платформ' : 'Туршилт'}</p>
              <ul className="space-y-1">
                {(LIVE ? [[entry.href, l(entry.label, entry.label)], DEMO_LINKS[2]] as const : DEMO_LINKS).map(([h, label]) => (
                  <li key={h}>
                    <Link className="inline-flex min-h-9 items-center hover:text-orange" href={h}>
                      {t(label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
          <div className="rounded-md border border-charcoal-3 p-5 text-sm leading-6 lg:col-span-3">
            <p className="eyebrow mb-2 text-orange">{t('Төслийн төлөв', 'Project status')}</p>
            <p className="text-on-dark-muted">{entry.status}. {LIVE ? t('Албан ёсны цагийг «Хөтөлбөр» хэсгээс шалгана уу.', 'Check the Programme page for the official timings.') : t('Огноо, байршлыг баталгаажсаны дараа зарлана.', 'The date and venue will be announced after confirmation.')}</p>
            <Link className="mt-2 inline-flex min-h-11 items-center underline" href="/#partners">Хамтын ажиллагаа</Link>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-charcoal-3 pt-6 text-xs text-on-dark-muted sm:flex-row sm:justify-between">
          <p>{t('© 2026 ZEVQORA · HACK THE DARKHAN brand · Merch болон тайзны зургууд нь загвар.', '© 2026 ZEVQORA · HACK THE DARKHAN brand · Merch and stage images are concept mockups.')}</p>
          <p className="font-mono">БОДИТ САНАА. БОДИТ БҮТЭЭЛ.</p>
        </div>
      </div>
    </footer>
  );
}
