'use client';

// Sponsors appear publicly only after an organizer marks them approved AND published. Live mode only.
import Image from 'next/image';
import type {Logo} from '@/lib/darkhan';
import { useOps } from '@/features/ops/kit';
import { useLang } from '@/lib/i18n/lang';

export function ApprovedSponsors() {
  const { t } = useLang();
  const { data } = useOps<{ logos?:Logo[];sponsors: { name: string; tier: string; website: string }[] }>('public');
  if (!data?.sponsors.length && !data?.logos?.length) return null;
  return (
    <div className="mt-4">
      <p className="eyebrow text-on-dark-muted">{t('Батлагдсан түншүүд', 'Confirmed partners')}</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {data.logos?.map(s=>{
          const logo=<Image unoptimized width={132} height={64} className="h-16 object-contain bg-paper p-2" alt={s.alt} src={'/api/v2/logos/'+s.asset}/>;
          return <li key={s.asset}>{s.link?<a href={s.link} rel="noopener noreferrer">{logo}</a>:logo}</li>
        })}
        {data.sponsors.map((s) => (
          <li key={s.name} className="rotate-[-1deg] rounded-sm border-2 border-paper bg-orange px-3 py-1 font-display text-lg font-black text-charcoal uppercase shadow-[3px_3px_0_#f4f1ea]">
            {s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
