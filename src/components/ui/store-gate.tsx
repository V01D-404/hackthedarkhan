'use client';

import type { ReactNode } from 'react';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';

/** Avoids flashing seed data before the stored local session is applied (no hydration mismatch). */
export function StoreGate({ children, lines = 4 }: { children: ReactNode; lines?: number }) {
  const { hydrated } = useDemo();
  const { t } = useLang();
  if (hydrated) return <>{children}</>;
  return (
    <div aria-busy="true" aria-label={t('Demo өгөгдөл ачаалж байна', 'Loading demo data')} className="space-y-3 py-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-md bg-cream-deep/70" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}
