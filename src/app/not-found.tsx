'use client';

import Link from 'next/link';
import { BrandMark } from '@/components/brand/brand';
import { useLang } from '@/lib/i18n/lang';

export default function NotFound() {
  const { t } = useLang();
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-6">
      <BrandMark size={56} />
      <p className="eyebrow mt-8 text-muted">404</p>
      <h1 className="display-xl mt-2 text-7xl">{t('Хуудас олдсонгүй.', 'Page not found.')}</h1>
      <p className="mt-4 text-muted">{t('Энэ хаяг demo-д байхгүй байна.', 'This address does not exist in the demo.')}</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-primary">
          {t('Нүүр хуудас', 'Homepage')}
        </Link>
        <Link href="/demo" className="btn btn-outline">
          {t('Demo төв', 'Demo hub')}
        </Link>
      </div>
    </main>
  );
}
