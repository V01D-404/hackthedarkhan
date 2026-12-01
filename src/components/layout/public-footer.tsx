'use client';

import Link from 'next/link';
import { Wordmark } from '@/components/brand/brand';
import { LIVE } from '@/lib/app-mode';
import { EVENT } from '@/lib/demo/config';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const LINKS = [
  ['/about', l('Хакатоны тухай', 'About')],
  ['/tracks', l('Чиглэлүүд', 'Tracks')],
  ['/schedule', l('Хуваарь', 'Schedule')],
  ['/projects', l('Төслүүд', 'Projects')],
  ['/faq', l('Түгээмэл асуулт', 'FAQ')],
  ...(LIVE ? ([['/certificates', l('Гэрчилгээ шалгах', 'Verify a certificate')]] as const) : ([['/demo', l('Demo төв', 'Demo hub')]] as const)),
] as const;

export function PublicFooter() {
  const { t } = useLang();
  return (
    <footer className="relative z-[3] border-t border-line bg-cream">
      <div className="wrap flex flex-col gap-8 py-10 md:flex-row md:items-start md:justify-between">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm leading-6 text-muted">
            {t('Зохион байгуулагч', 'Organized by')} <strong className="font-semibold text-charcoal">{EVENT.organizer}</strong>
            {LIVE ? '' : ` — ${t(EVENT.organizerNote).toLowerCase()}`}
          </p>
        </div>
        <nav aria-label={t('Хөлийн цэс', 'Footer menu')}>
          <ul className="grid grid-cols-2 gap-x-10 gap-y-1 text-sm sm:grid-cols-3">
            {LINKS.map(([h, label]) => (
              <li key={h}>
                <Link className="inline-flex min-h-9 items-center text-muted transition-colors hover:text-charcoal" href={h}>
                  {t(label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="wrap flex flex-col gap-1 border-t border-line py-5 text-xs text-muted sm:flex-row sm:justify-between">
        <p>© 2026 ZEVQORA · HACK THE DARKHAN</p>
        <p>{t('Бодит санаа. Бодит бүтээл.', 'Real ideas. Real builds.')}</p>
      </div>
    </footer>
  );
}
