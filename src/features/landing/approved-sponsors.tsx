'use client';

// Sponsors appear publicly only after an organizer marks them approved AND published. Live mode only.
import { useOps } from '@/features/ops/kit';
import { useLang } from '@/lib/i18n/lang';

export function ApprovedSponsors() {
  const { t } = useLang();
  const { data } = useOps<{ sponsors: { name: string; tier: string; website: string }[] }>('public');
  if (!data?.sponsors.length) return null;
  return (
    <div>
      <h3 className="text-[0.8125rem] font-medium text-muted">{t('Баталгаажсан түншүүд', 'Confirmed partners')}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {data.sponsors.map((s) => (
          <li key={s.name} className="surface rounded-md px-4 py-2.5 font-semibold">
            {s.website ? (
              <a href={s.website} target="_blank" rel="noopener noreferrer" className="link-underline">
                {s.name}
              </a>
            ) : (
              s.name
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
