'use client';

import {portal} from '@/lib/darkhan';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { OpsState, useOps } from '@/features/ops/kit';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';

type PublicEvent = {
  facts: { dateConfirmed: boolean; eventDate: string; venueConfirmed: boolean; venueName: string; capacity: number };
  schedulePublished: boolean;
  schedule: { id: string; startsAt: string; titleMn: string; titleEn: string }[];
};

export function LiveEventFacts() {
  const { t } = useLang();
  const { data, error } = useOps<PublicEvent>('public', 30_000);
  return (
    <div className="lg:col-span-5 lg:col-start-8">
      <OpsState error={error} loading={!data}>
        {data && <dl className="grid grid-cols-2 border-y border-charcoal bg-cream/70">
          <div className="min-w-0 px-3 py-4"><dt className="eyebrow text-muted">{t('Хэзээ', 'When')}</dt><dd className="font-display mt-2 break-words text-2xl font-extrabold">{data.facts.eventDate || t('Удахгүй зарлана', 'To be announced')}{data.facts.eventDate && !data.facts.dateConfirmed && <span className="mt-1 block font-sans text-xs font-semibold text-muted">{t('Урьдчилсан тов', 'Proposed date')}</span>}</dd></div>
          <div className="min-w-0 border-l border-charcoal px-3 py-4"><dt className="eyebrow text-muted">{t('Хаана', 'Where')}</dt><dd className="font-display mt-2 break-words text-2xl font-extrabold">{data.facts.venueName || t('Дархан · танхим хүлээгдэж байна', 'Darkhan · venue pending')}{data.facts.venueName && !data.facts.venueConfirmed && <span className="mt-1 block font-sans text-xs font-semibold text-muted">{t('Урьдчилсан байршил', 'Proposed venue')}</span>}</dd></div>
        </dl>}
      </OpsState>
    </div>
  );
}

export function LiveTrackList() {
  const { t, lang } = useLang();
  const { extra, hydrated, offline } = useDemo();
  const tracks = (extra?.trackSeats ?? []).filter((track) => !track.archived);
  return (
    <OpsState error={offline ? 'unavailable' : null} loading={!hydrated}>
      {tracks.length ? <ul aria-label={t('Бүтээх чиглэлүүд', 'Build tracks')} className="border-t border-charcoal">
        {tracks.map((track, i) => <li id={track.id} key={track.id} className="scroll-mt-24 flex min-w-0 items-center gap-4 border-b border-charcoal py-5">
          <span aria-hidden className="shrink-0 font-mono text-sm text-muted">{String(i + 1).padStart(2, '0')}</span>
          <div className="min-w-0 flex-1"><h3 className="font-display break-words text-[clamp(1.75rem,4vw,3.75rem)] leading-none font-extrabold">{lang === 'mn' ? track.name : track.nameEn || track.name}</h3>
          {!portal&&<p className="mt-2 text-sm text-muted">{track.capacity} {t('суудлын багтаамж', 'seat capacity')}</p>}</div>
          <Link href={portal?'/event':'/apply'} aria-label={t('Хакатоны бүртгэл', 'Event enrollment')} className="btn btn-outline shrink-0"><ArrowUpRight className="size-5" aria-hidden /></Link>
        </li>)}
      </ul> : <p className="text-muted">{t('Чиглэлүүдийг удахгүй нийтэлнэ.', 'Tracks will be published soon.')}</p>}
    </OpsState>
  );
}

export function LiveProgrammePreview() {
  const { t } = useLang();
  const { data, error } = useOps<PublicEvent>('public', 30_000);
  return <OpsState error={error} loading={!data}>
    {data?.schedulePublished && data.schedule.length ? <ol className="border-t border-charcoal">
      {data.schedule.slice(0, 5).map((item) => <li key={item.id} className="grid grid-cols-[5rem_1fr] gap-4 border-b border-charcoal py-5 sm:grid-cols-[9rem_1fr]">
        <time className="font-display text-3xl font-bold tabular-nums">{item.startsAt}</time><span className="font-display text-2xl font-bold">{t(item.titleMn, item.titleEn)}</span>
      </li>)}
    </ol> : <p className="font-display text-3xl font-bold">{t('Хөтөлбөр хараахан нийтлэгдээгүй байна.', 'The programme has not been published yet.')}</p>}
  </OpsState>;
}
