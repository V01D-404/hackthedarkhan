'use client';

// Public event information read from the server: facts (date, venue), tracks and the published
// programme. Nothing here is static: an unconfirmed date or venue is shown as not announced yet.
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { TRACK_COPY } from '@/components/public/sections';
import { Reveal } from '@/components/motion/reveal';
import { cx } from '@/components/ui/primitives';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { OpsState, useOps } from '@/features/ops/kit';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';
import type { CategoryId } from '@/lib/demo/types';

export type PublicEvent = {
  facts: { dateConfirmed: boolean; eventDate: string; venueConfirmed: boolean; venueName: string; capacity: number };
  schedulePublished: boolean;
  schedule: { id: string; startsAt: string; titleMn: string; titleEn: string }[];
};

function FactSkeleton() {
  return <span aria-hidden className="skeleton mt-2 block h-6 w-32 rounded-md" />;
}

/** Date, venue and registration status in one quiet band. */
export function LiveEventFacts({ className }: { className?: string }) {
  const { t } = useLang();
  const { data, error } = useOps<PublicEvent>('public', 30_000);
  const entry = useRegistrationEntry();
  const pending = !data && !error;
  const facts = [
    { icon: CalendarDays, label: t('Хэзээ', 'When'), value: data ? (data.facts.dateConfirmed ? data.facts.eventDate : t('Удахгүй зарлана', 'To be announced')) : null },
    { icon: MapPin, label: t('Хаана', 'Where'), value: data ? (data.facts.venueConfirmed ? data.facts.venueName : t('Дархан · танхим удахгүй', 'Darkhan · venue to be announced')) : null },
    { icon: Ticket, label: t('Бүртгэл', 'Registration'), value: entry.status },
  ];
  return (
    <dl className={cx('surface grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0', className)} aria-busy={pending}>
      {facts.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex min-w-0 items-start gap-3 px-5 py-4">
          <Icon className="mt-0.5 size-5 shrink-0 text-orange-ink" aria-hidden />
          <div className="min-w-0">
            <dt className="text-[0.8125rem] font-medium text-muted">{label}</dt>
            {value ? <dd className="mt-0.5 font-semibold break-words">{value}</dd> : error ? <dd className="mt-0.5 font-semibold text-muted">{t('Одоогоор харуулах боломжгүй', 'Unavailable right now')}</dd> : <FactSkeleton />}
          </div>
        </div>
      ))}
    </dl>
  );
}

/** The tracks as they are configured for the event. `detail` adds example ideas (tracks page). */
export function LiveTrackList({ detail = false }: { detail?: boolean }) {
  const { t, lang } = useLang();
  const { extra, hydrated, offline } = useDemo();
  const tracks = (extra?.trackSeats ?? []).filter((track) => !track.archived);
  return (
    <OpsState error={offline ? 'unavailable' : null} loading={!hydrated}>
      {tracks.length ? (
        <Reveal as="ul" stagger aria-label={t('Бүтээх чиглэлүүд', 'Build tracks')} className={cx('grid gap-4', tracks.length > 1 && 'md:grid-cols-2', tracks.length > 2 && 'lg:grid-cols-3')}>
          {tracks.map((track) => {
            const copy = TRACK_COPY[track.id as CategoryId] as (typeof TRACK_COPY)[CategoryId] | undefined;
            const Icon = copy?.icon;
            return (
              <li id={track.id} key={track.id} className="card-lift surface flex min-w-0 scroll-mt-24 flex-col p-6">
                <div className="flex items-center justify-between gap-3">
                  {Icon ? (
                    <span aria-hidden className="grid size-11 place-items-center rounded-md bg-orange-soft text-orange-ink">
                      <Icon className="size-5" />
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="text-[0.8125rem] font-medium text-muted tabular-nums">
                    {track.capacity} {t('суудал', 'seats')}
                  </span>
                </div>
                <h3 className="mt-5 text-xl leading-tight font-bold tracking-[-0.02em] break-words">{lang === 'mn' ? track.name : track.nameEn || track.name}</h3>
                {copy && <p className="mt-2 text-[0.9375rem] leading-6 text-muted">{t(copy.lede)}</p>}
                {detail && copy && (
                  <>
                    <ul className="mt-5 space-y-2 border-t border-line pt-5 text-sm">
                      {copy.examples.map((ex) => (
                        <li key={ex.mn} className="flex gap-2.5">
                          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-orange" />
                          {t(ex)}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-5 text-sm leading-6 text-muted">{t(copy.forYou)}</p>
                  </>
                )}
              </li>
            );
          })}
        </Reveal>
      ) : (
        <p className="surface p-6 text-muted">{t('Чиглэлүүдийг удахгүй нийтэлнэ.', 'Tracks will be published soon.')}</p>
      )}
    </OpsState>
  );
}

/** Published run of show as a timeline. `limit` shortens it for the home page. */
export function LiveProgramme({ limit }: { limit?: number }) {
  const { t } = useLang();
  const { data, error } = useOps<PublicEvent>('public', 30_000);
  const items = data?.schedulePublished ? (limit ? data.schedule.slice(0, limit) : data.schedule) : [];
  return (
    <OpsState error={error} loading={!data}>
      {items.length ? (
        <Reveal as="ol" stagger className="timeline">
          {items.map((item) => (
            <li key={item.id} className="timeline-row grid grid-cols-[4.25rem_1.25rem_1fr] items-start gap-x-3 sm:grid-cols-[5.5rem_1.25rem_1fr] sm:gap-x-5">
              <time dateTime={item.startsAt} className="pt-3.5 text-right font-semibold tabular-nums sm:text-lg">
                {item.startsAt}
              </time>
              <span aria-hidden className="timeline-dot" />
              <p className="border-b border-line py-3.5 font-medium sm:text-lg">{t(item.titleMn, item.titleEn)}</p>
            </li>
          ))}
        </Reveal>
      ) : (
        <div className="surface flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium">{t('Хөтөлбөр хараахан нийтлэгдээгүй байна.', 'The programme has not been published yet.')}</p>
          {limit ? null : (
            <Link href="/faq" className="btn btn-sm btn-outline">
              {t('Түгээмэл асуулт', 'FAQ')} <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </OpsState>
  );
}

/** Kept for existing imports. */
export const LiveProgrammePreview = () => <LiveProgramme limit={5} />;
