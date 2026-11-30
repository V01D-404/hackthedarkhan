'use client';

import type { ReactNode } from 'react';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';

/** Avoids flashing seed data before the stored local session is applied (no hydration mismatch). */
export function StoreGate({ children, lines = 4 }: { children: ReactNode; lines?: number }) {
  const { hydrated, live, offline } = useDemo();
  const { t } = useLang();
  if (live && offline) return <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-4 text-sm text-danger">{t('Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.', 'Could not connect to the server. Please try again.')}</p>;
  if (hydrated) return <>{children}</>;
  return (
    <div aria-busy="true" aria-label={live ? t('Өгөгдөл ачаалж байна', 'Loading data') : t('Demo өгөгдөл ачаалж байна', 'Loading demo data')} className="space-y-3 py-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-md bg-cream-deep/70" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}
