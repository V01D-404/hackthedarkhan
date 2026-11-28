'use client';

import { cx } from '@/components/ui/primitives';
import { LANGS } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const LABEL = { mn: 'MN', en: 'EN' } as const;
const NAME = { mn: 'Монгол хэл', en: 'English' } as const;

/** Segmented MN / EN switch. Similarity: same control on the public site and in the platform. */
export function LangSwitch({ tone = 'light', size = 'sm', className }: { tone?: 'light' | 'dark'; size?: 'sm' | 'lg'; className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t('Хэл сонгох', 'Choose language')} className={cx('inline-flex shrink-0 items-center rounded-xs border p-0.5', tone === 'dark' ? 'border-charcoal-3' : 'border-line-strong bg-paper', className)}>
      {LANGS.map((l) => {
        const active = lang === l;
        return (
          <button
            key={l}
            type="button"
            lang={l}
            title={NAME[l]}
            aria-pressed={active}
            onClick={() => setLang(l)}
            className={cx(
              'inline-flex items-center justify-center rounded-[2px] font-mono font-bold tracking-[0.06em] transition-colors',
              size === 'lg' ? 'min-h-11 min-w-14 px-3 text-sm' : 'min-h-6 min-w-8 px-1.5 text-[11px]',
              active
                ? tone === 'dark'
                  ? 'bg-orange text-charcoal'
                  : 'bg-charcoal text-paper'
                : tone === 'dark'
                  ? 'text-on-dark-muted hover:text-on-dark'
                  : 'text-muted hover:text-charcoal',
            )}
          >
            {LABEL[l]}
          </button>
        );
      })}
    </div>
  );
}
