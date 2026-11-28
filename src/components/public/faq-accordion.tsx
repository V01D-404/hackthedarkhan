'use client';

import { Plus } from 'lucide-react';
import { StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { type FaqItem, statusTone } from './sections';

/** Native <details> accordion: keyboard + screen-reader accessible without JS. */
export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const { t } = useLang();
  return (
    <div className="divide-y divide-line border-y border-charcoal">
      {items.map((f) => {
        const st = statusTone(f.status);
        return (
          <details key={f.q.en} className="group">
            <summary className="flex min-h-16 cursor-pointer items-center gap-4 py-4 hover:text-orange-ink">
              <span className="flex-1 text-[1.0625rem] leading-6 font-semibold">{t(f.q)}</span>
              <StatusTag tone={st.tone} className="hidden sm:inline-flex">
                {t(st.label)}
              </StatusTag>
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-sm border border-charcoal transition-transform duration-200 group-open:rotate-45 group-open:bg-charcoal group-open:text-paper">
                <Plus className="size-4" />
              </span>
            </summary>
            <div className="pb-6 pr-12 text-[1rem] leading-7 text-muted">
              <StatusTag tone={st.tone} className="mb-2 sm:hidden">
                {t(st.label)}
              </StatusTag>
              <p>{t(f.a)}</p>
            </div>
          </details>
        );
      })}
    </div>
  );
}
