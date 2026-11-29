import Link from 'next/link';
import { BrandMark } from '@/components/brand/brand';
import { LIVE } from '@/lib/app-mode';

const links = [
  ['/about', 'Эвентийн тухай'],
  ['/schedule', 'Санал болгосон хуваарь'],
  ['/projects', 'Бүтээлийн үзэсгэлэн'],
  ['/faq', 'Асуулт, хариулт'],
] as const;

export function PublicFooter() {
  return (
    <footer className="relative z-[3] border-t border-charcoal bg-charcoal text-paper">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-6 px-5 py-8 sm:px-10">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <div><p className="font-display text-2xl leading-tight font-extrabold uppercase">Hack the Darkhan</p><p className="text-sm text-on-dark-muted">Зохион байгуулагч · ZEVQORA</p></div>
        </div>
        <nav aria-label="Хөлийн цэс" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {links.map(([href, label]) => <Link key={href} className="inline-flex min-h-11 items-center hover:underline" href={href}>{label}</Link>)}
          <Link className="inline-flex min-h-11 items-center hover:underline" href={LIVE ? '/login' : '/demo'}>{LIVE ? 'Нэвтрэх' : 'Туршилтын аялал'}</Link>
        </nav>
      </div>
      <div className="mx-auto max-w-7xl border-t border-charcoal-3 px-5 py-4 text-xs text-on-dark-muted sm:px-10">
        © 2026 ZEVQORA · Огноо, байршлыг баталгаажсаны дараа зарлана.
      </div>
    </footer>
  );
}
