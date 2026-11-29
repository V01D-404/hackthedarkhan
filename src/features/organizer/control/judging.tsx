'use client';

// Results board, category winners + Grand Prize, publication, certificates.
import { Award, Crown, ScrollText } from 'lucide-react';
import { Panel, StatusTag, TrackTag } from '@/components/ui/primitives';
import { CATEGORIES } from '@/lib/demo/config';
import type { CategoryId } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';
import { Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

export function JudgingTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const projects: any[] = d.projects;
  const award = (kind: string, track: string) => (d.awards as any[]).find((a) => a.kind === kind && a.trackId === track)?.projectId ?? '';
  const ready = (p: any) => p.open > 0 && p.locked >= p.open;
  const slot = (kind: 'category' | 'grand', track: '' | CategoryId, label: string, icon: React.ReactNode) => {
    const options = projects.filter((p) => ready(p) && (kind === 'grand' || p.track === track));
    return (
      <div className="rounded-md border-2 border-charcoal bg-white p-4">
        <p className="flex items-center gap-2 font-display text-lg font-black uppercase">{icon}{label}</p>
        <select aria-label={label} className="input mt-3" value={award(kind, track)} onChange={(e) => void run('setAward', { kind, trackId: track, projectId: e.target.value || null })}>
          <option value="">{t('— сонгоогүй —', '— not decided —')}</option>
          {options.map((p) => <option key={p.id} value={p.id}>{p.title} · {p.team} · {p.avg ?? '—'}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted">{t('Зөвхөн бүх оноо нь түгжигдсэн төсөл.', 'Only projects with every score locked.')}</p>
      </div>
    );
  };
  return (
    <div className="space-y-5">
      <Panel title={t('Үр дүнгийн самбар', 'Results board')} eyebrow={t('Нийтлэх хүртэл нууц · 100 онооны нэг рубрик', 'Private until published · one 100-point rubric')}>
        <Table head={[t('Төсөл', 'Project'), t('Чиглэл', 'Track'), t('Баг', 'Team'), t('Түгжсэн оноо', 'Locked scores'), t('Дундаж', 'Average')]} empty={t('Илгээсэн төсөл алга.', 'No submitted projects.')}
          rows={projects.map((p) => [<span key="p" className="font-semibold">{p.title}</span>, <TrackTag key="t" id={p.track as CategoryId} />, p.team, <span key="l" className="font-mono">{p.locked}/{p.open}</span>, <span key="a" className="font-mono font-bold">{p.avg ?? '—'}</span>])} />
      </Panel>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CATEGORIES.map((c) => <div key={c.id}>{slot('category', c.id, t(c.mn, c.name), <Award className="size-5 text-orange-ink" aria-hidden />)}</div>)}
        {slot('grand', '', 'Grand Prize', <Crown className="size-5 text-orange-ink" aria-hidden />)}
      </div>
      <Panel title={t('Нийтлэх ба гэрчилгээ', 'Publication & certificates')} actions={<StatusTag tone={d.settings.resultsPublished ? 'success' : 'pending'}>{d.settings.resultsPublished ? t('Нийтлэгдсэн', 'Published') : t('Нууц', 'Private')}</StatusTag>}>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-dark" onClick={() => void run('setResultsPublished', { published: !d.settings.resultsPublished })}>{d.settings.resultsPublished ? t('Үр дүнг нуух', 'Hide results') : t('Үр дүн нийтлэх', 'Publish results')}</button>
          <button type="button" className="btn btn-primary" disabled={!d.settings.resultsPublished} onClick={() => void run('issueCertificates', {})}><ScrollText className="size-4" aria-hidden /> {t('Гэрчилгээ олгох', 'Issue certificates')}</button>
        </div>
        <p className="mt-2 text-xs text-muted">{t('Оролцсон (check-in хийсэн) бүх хүнд оролцооны, шагналт багийн гишүүдэд шагналын гэрчилгээ. Код бүрийг /certificates хуудсаар шалгана. Давхар олгохгүй.', 'Participation certificates for everyone who checked in; winner certificates for awarded teams. Each code is verifiable on /certificates. Never duplicated.')}</p>
        <div className="mt-4">
          <Table head={[t('Код', 'Code'), t('Төрөл', 'Kind'), t('Эзэмшигч', 'Holder'), t('Төсөл', 'Project'), '']} empty={t('Гэрчилгээ олгоогүй.', 'No certificates issued.')}
            rows={(d.certificates as any[]).slice(0, 60).map((c) => [<a key="c" className="link-underline font-mono text-xs" href={`/certificates?code=${c.code}`}>{c.code}</a>, c.kind, c.holder, c.project || '—', c.revoked ? <StatusTag key="r" tone="danger">{t('Хүчингүй', 'Revoked')}</StatusTag> : <button key="r" type="button" className="btn btn-sm btn-ghost" onClick={() => void run('revokeCertificate', { certificateId: c.id })}>{t('Хүчингүй болгох', 'Revoke')}</button>])} />
        </div>
      </Panel>
    </div>
  );
}
