'use client';

// Sponsors appear publicly only after an organizer marks them approved AND published. Live mode only.
import { useOps } from '@/features/ops/kit';
import { useLang } from '@/lib/i18n/lang';

export function ApprovedSponsors() {
  const { t } = useLang();
  const { data } = useOps<{ sponsors: { name: string; tier: string; website: string }[] }>('public');
  if (!data?.sponsors.length) return null;
  return (
    <div className="mt-4">
      <p className="eyebrow text-on-dark-muted">{t('Батлагдсан түншүүд', 'Confirmed partners')}</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {data.sponsors.map((s) => (
          <li key={s.name} className="rotate-[-1deg] rounded-sm border-2 border-paper bg-orange px-3 py-1 font-display text-lg font-black text-charcoal uppercase shadow-[3px_3px_0_#f4f1ea]">
            {s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
