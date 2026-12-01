'use client';

import { LIVE } from '@/lib/app-mode';
import { Code2, Hammer, Layers, SearchX, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ButtonLink, cx, DemoTag, EmptyState, StatusTag, TrackTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { OpsState, useOps } from '@/features/ops/kit';
import { CATEGORIES } from '@/lib/demo/config';
import { byId, categoryLeaders, projectResult } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import type { ProjectKind } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

export const KIND: Record<ProjectKind, { label: L; icon: typeof Code2 }> = {
  software: { label: l('Програм хангамж', 'Software'), icon: Code2 },
  physical: { label: l('Биет прототип', 'Physical prototype'), icon: Hammer },
  hybrid: { label: l('Холимог', 'Hybrid'), icon: Layers },
};

/** Public page intro (client, so it follows the language switch). */
export function ProjectsIntro() {
  const { t, lang } = useLang();
  if (LIVE)
    return (
      <>
        <h1 className="text-[clamp(2rem,1.3rem+3vw,3.5rem)] leading-[1.05] font-bold tracking-[-0.03em]">{t('Төслүүд', 'Projects')}</h1>
        <p className="mt-4 max-w-xl text-[1.0625rem] leading-7 text-muted">{t('Зөвшөөрөлтэй, баталгаажсан төслүүд энд гарна.', 'Projects appear here once results are published.')}</p>
      </>
    );
  return (
    <>
      <p className="text-sm font-medium text-muted">{t('Төслийн галерей · зохиомол', 'Project gallery · fictional')}</p>
      <h1 className="mt-2 text-[clamp(2rem,1.3rem+3vw,3.5rem)] leading-[1.05] font-bold tracking-[-0.03em]">{t('Экспогийн жишээ', 'An expo preview')}</h1>
      <p className="mt-6 max-w-2xl text-lg leading-8 text-muted">
        {lang === 'mn' ? (
          <>
            Доорх бүх төсөл <strong className="text-charcoal">DEMO зохиомол</strong> — бодит баг, ялагч, оролцогч биш. Олон нийтийн картанд хувь хүний мэдээлэл харуулахгүй, зөвхөн багийн
            нэр. Оноо зохион байгуулагч “нийтлэх” үйлдэл хийхээс өмнө харагдахгүй.
          </>
        ) : (
          <>
            Every project below is <strong className="text-charcoal">DEMO fiction</strong> — not real teams, winners or participants. Public cards show no personal data, only team names.
            Scores stay hidden until an organizer explicitly “publishes” them.
          </>
        )}
      </p>
    </>
  );
}

type PublicAwards = {
  results: { kind: string; track: string | null; title: string; team: string }[];
  tracks: { id: string; name: string; nameEn: string }[];
};

function LivePublishedResults() {
  const { t, lang } = useLang();
  const { data, error } = useOps<PublicAwards>('public', 20_000);
  return (
    <OpsState error={error} loading={!data}>
      {!!data?.results.length && (
        <section aria-labelledby="official-results-h" className="mb-10 rounded-lg border border-line-strong bg-paper p-5 sm:p-6">
          <h2 id="official-results-h" className="flex items-center gap-2 text-lg font-bold">
            <Trophy className="size-5 text-orange-ink" aria-hidden /> {t('Албан ёсны үр дүн', 'Official results')}
          </h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {data.results.map((award) => {
              const track = data.tracks.find((item) => item.id === award.track);
              return (
                <li key={award.kind + ':' + (award.track ?? '')} className="rounded-md border border-line p-4">
                  <p className="text-sm font-semibold text-muted">{award.kind === 'grand' ? 'Grand Prize' : (track ? (lang === 'mn' ? track.name : track.nameEn) : (award.track ?? t('Чиглэл', 'Category')))}</p>
                  <p className="mt-3 font-bold">{award.title}</p>
                  <p className="text-sm text-muted">{award.team}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </OpsState>
  );
}

export function ProjectGallery() {
  const { state, extra } = useDemo();
  const { t } = useLang();
  const [cat, setCat] = useState<string>('all');
  const [kind, setKind] = useState<ProjectKind | 'all'>('all');

  const submitted = state.projects.filter((p) => p.status === 'submitted' && (!LIVE || p.publicProject));
  const list = useMemo(() => submitted.filter((p) => (cat === 'all' || p.category === cat) && (kind === 'all' || p.kind === kind)), [submitted, cat, kind]);
  const leaders = !LIVE && state.resultsPublished ? categoryLeaders(state) : [];
  const categories = LIVE ? (extra?.trackSeats ?? []).filter((c) => !c.archived || submitted.some((p) => p.category === c.id)) : CATEGORIES;
  const leaderIds = new Set(leaders.map((x) => x.leader?.project.id).filter(Boolean));

  const chip = (active: boolean) =>
    cx('inline-flex min-h-11 items-center gap-2 rounded-sm border px-3.5 text-sm font-semibold transition-colors', active ? 'border-line-strong bg-charcoal text-paper' : 'border-line-strong bg-paper text-charcoal hover:border-line-strong');

  return (
    <StoreGate>
      {LIVE && <LivePublishedResults />}
      {!LIVE && state.resultsPublished && (
        <section aria-labelledby="results-h" className="anim-rise mb-10 rounded-lg border border-line-strong bg-paper p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="results-h" className="flex items-center gap-2 text-lg font-bold">
              <Trophy className="size-5 text-orange-ink" aria-hidden /> {t('DEMO үр дүн', 'DEMO results')}
            </h2>
            <DemoTag>{t('Зохиомол · бодит ялагч биш', 'Fictional · not real winners')}</DemoTag>
          </div>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {leaders.map(({ category, leader }) => (
              <li key={category.id} className="rounded-md border border-line p-4">
                <TrackTag id={category.id} long />
                {leader ? (
                  <>
                    <p className="mt-3 font-bold">{t(leader.project.title)}</p>
                    <p className="text-sm text-muted">
                      {t(byId(state.teams, leader.project.teamId)?.name ?? '—')} ·{' '}
                      {t(`дундаж ${leader.average}/100 (${leader.lockedCount} шүүгч)`, `average ${leader.average}/100 (${leader.lockedCount} judges)`)}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-muted">{t('Хангалттай түгжигдсэн үнэлгээ алга (≥2 шаардлагатай).', 'Not enough locked reviews (≥2 required).')}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <fieldset>
          <legend className="eyebrow mb-2 text-muted">{t('Чиглэл', 'Track')}</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(cat === 'all')} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
              {t('Бүгд', 'All')}
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" className={chip(cat === c.id)} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="kind" className="eyebrow mb-2 block text-muted">
            {t('Төрөл', 'Type')}
          </label>
          <select id="kind" className="input sm:w-56" value={kind} onChange={(e) => setKind(e.target.value as ProjectKind | 'all')}>
            <option value="all">{t('Бүх төрөл', 'All types')}</option>
            {Object.entries(KIND).map(([k, v]) => (
              <option key={k} value={k}>
                {t(v.label)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {LIVE ? t(`${list.length} төсөл харагдаж байна · нийт ${submitted.length} нийтэд нээлттэй төсөл`, `Showing ${list.length} of ${submitted.length} public projects`) : t(`${list.length} төсөл харагдаж байна · нийт ${submitted.length} DEMO илгээлт`, `Showing ${list.length} projects · ${submitted.length} DEMO submissions in total`)}
      </p>

      {list.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<SearchX />}
            title={t('Энэ шүүлтүүрт тохирох төсөл алга', 'No projects match this filter')}
            action={
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setCat('all');
                  setKind('all');
                }}
              >
                {t('Шүүлтүүр арилгах', 'Clear filters')}
              </button>
            }
          >
            {LIVE ? t('Нийтлэх зөвшөөрөлтэй төслүүд батлагдсаны дараа энд харагдана.', 'Approved public projects will appear here.') : t('Өөр чиглэл, төрөл сонгох эсвэл demo-д шинэ төсөл илгээж үзээрэй.', 'Pick another track or type, or submit a new project in the demo.')}
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => {
            const team = byId(state.teams, p.teamId);
            const K = KIND[p.kind];
            const res = projectResult(state, p.id);
            return (
              <li key={p.id} className={cx('anim-rise flex flex-col rounded-lg border bg-paper p-5', leaderIds.has(p.id) ? 'border-line-strong ring-2 ring-orange' : 'border-line')}>
                <div className="flex items-center justify-between gap-2">
                  <TrackTag id={p.category} />
                  <DemoTag />
                </div>
                <h3 className="mt-4 text-2xl leading-[1.02] font-bold tracking-[-0.02em]">{t(p.title)}</h3>
                <p className="mt-1 text-sm font-semibold text-muted">{team ? t(team.name) : '—'}</p>
                <p className="mt-3 line-clamp-3 text-[0.9375rem] leading-6">{t(p.solution)}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                    <K.icon className="size-4" aria-hidden /> {t(K.label)}
                  </span>
                  {p.kind === 'physical' && <StatusTag tone="neutral">{t('Кодгүй', 'No code')}</StatusTag>}
                  {!LIVE && state.resultsPublished && res.average !== null && <StatusTag tone="info">{res.average}/100</StatusTag>}
                  {!LIVE && p.origin === 'session' && <StatusTag tone="live">{t('Энэ сешнд илгээсэн', 'Sent this session')}</StatusTag>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!LIVE && <div className="mt-10 flex flex-col items-start gap-3 rounded-md border border-dashed border-line-strong p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">{t('Төсөл илгээх урсгалыг builder-ийн demo самбараас туршина.', 'Try the submission flow from the builder demo dashboard.')}</p>
        <ButtonLink href="/builder/submit" variant="cobalt" size="sm">
          {t('Төсөл илгээх demo', 'Submission demo')}
        </ButtonLink>
      </div>}
    </StoreGate>
  );
}
