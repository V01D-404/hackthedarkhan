'use client';

// Event-day team formation console: pool → suggestions → individual answers → safe finalization.
import { Bot, Flag, Play, Shuffle, Users } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cx, Metric, Panel, SkillTag, StatusTag, TrackTag } from '@/components/ui/primitives';
import type { CategoryId, Skill } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';
import { Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

export function MatchingTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const [useAi, setUseAi] = useState(false);
  const [confirm, setConfirm] = useState<null | 'finalize' | 'cancel'>(null);
  const m = d.matching;
  const people: any[] = m.people;
  const byId = new Map(people.map((p) => [p.id, p]));
  const pool = people.filter((p) => p.checkedIn && p.optIn && !p.hasTeam);
  const inProposal = new Set<string>(m.proposals.filter((p: any) => p.status === 'pending').flatMap((p: any) => p.memberIds));
  const unmatched = pool.filter((p) => !inProposal.has(p.id));
  const active = m.session?.status === 'proposed';
  const confirmed = m.proposals.filter((p: any) => p.status === 'confirmed').length;
  const pending = m.proposals.filter((p: any) => p.status === 'pending');
  const declined = m.proposals.filter((p: any) => p.status === 'dissolved');

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-lg border border-line-strong bg-paper p-5 sm:grid-cols-4">
        <Metric label={t('Check-in хийсэн', 'Checked in')} value={people.filter((p) => p.checkedIn).length} />
        <Metric label={t('Тохируулгад нэгдсэн', 'Opted in, no team')} value={pool.length} tone="accent" />
        <Metric label={t('Бүрдсэн баг', 'Teams formed')} value={confirmed} />
        <Metric label={t('Хариу хүлээж буй', 'Awaiting answers')} value={pending.length} tone="muted" />
      </div>

      <Panel title={t('Баг бүрдүүлэлтийн шат', 'Team-formation round')} actions={m.session && <StatusTag tone={active ? 'pending' : 'success'}>{active ? t('Идэвхтэй', 'Active') : t('Дууссан', 'Closed')}</StatusTag>}>
        <ol className="mb-4 grid gap-2 text-sm sm:grid-cols-4">
          {[t('QR check-in', 'QR check-in'), t('Оролцогч өөрөө нэгдэнэ', 'Participants opt in'), t('Систем санал гаргана', 'System suggests'), t('Хүн бүр зөвшөөрнө', 'Everyone confirms')].map((s, i) => (
            <li key={s} className="flex items-center gap-2 rounded-sm border border-line bg-white px-3 py-2"><span className="font-mono text-xs font-bold text-orange-ink">0{i + 1}</span>{s}</li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" disabled={active || pool.length < 2} onClick={() => void run('startMatching', { useAi })}>
            <Play className="size-4" aria-hidden /> {t('Санал гаргах', 'Generate suggestions')}
          </button>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} disabled={!d.settings.aiMatchingEnabled || !d.ai.configured} />
            <Bot className="size-4" aria-hidden /> {t('Claude-аар эрэмбэлэх (заавал биш)', 'Rank with Claude (optional)')}
          </label>
          {active && <button type="button" className="btn btn-dark" onClick={() => setConfirm('finalize')}><Flag className="size-4" aria-hidden /> {t('Шатыг дуусгах', 'Finalize round')}</button>}
          {active && <button type="button" className="btn btn-ghost" onClick={() => setConfirm('cancel')}>{t('Цуцлах', 'Cancel round')}</button>}
        </div>
        <p className="mt-3 text-xs text-muted">
          {t('Хатуу нөхцөл: check-in, өөрөө нэгдсэн, баггүй, ижил чиглэл, ижил насны бүлэг, 2–4 гишүүн. AI зөвхөн хүчинтэй хувилбаруудаас сонгоно; нэргүй ур чадварын профайл л илгээгдэнэ. Түлхүүргүй үед систем өөрөө ажиллана.', 'Hard rules: checked in, opted in, no team, same category, same age cohort, 2–4 members. AI may only choose between valid options and sees anonymous skill profiles only. Works without an API key.')}
          {!d.ai.configured && ` ${t('AI тохируулаагүй.', 'AI not configured.')}`}
          {m.session?.aiRanked && ` ${t('Энэ шатыг AI эрэмбэлсэн.', 'This round was AI-ranked.')}`}
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {pending.map((p: any) => <Proposal key={p.id} p={p} byId={byId} run={run} others={pending.filter((x: any) => x.id !== p.id && x.track === p.track && x.band === p.band)} />)}
      </div>
      {!pending.length && active && <p className="text-sm text-muted">{t('Хариу хүлээж буй санал алга.', 'No suggestions awaiting answers.')}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t('Үлдсэн оролцогчид', 'Unmatched participants')} eyebrow={t('Санал аваагүй / татгалзсан', 'No suggestion or declined')}>
          <Table head={[t('Нэр', 'Name'), t('Чиглэл', 'Track'), t('Нас', 'Band'), t('Ур чадвар', 'Skills')]} empty={t('Бүгд саналтай.', 'Everyone has a suggestion.')}
            rows={unmatched.map((p) => [p.name, <TrackTag key="t" id={p.track as CategoryId} />, p.band, <span key="s" className="flex flex-wrap gap-1">{p.skills.map((s: string) => <SkillTag key={s} skill={s as Skill} />)}</span>])} />
          <p className="mt-2 text-xs text-muted">{t('Ганцаараа үлдсэн насны бүлэг/чиглэлд тохирох хүн байхгүй бол санал гарахгүй — хэнийг ч албадахгүй.', 'If nobody else shares a category and age cohort, no suggestion is made — nobody is forced.')}</p>
        </Panel>
        <Panel title={t('Зөрчил, татгалзсан', 'Conflicts & declines')}>
          {declined.length ? <ul className="space-y-2 text-sm">{declined.map((p: any) => (
            <li key={p.id} className="rounded-sm border border-line bg-white p-2">{p.memberIds.map((id: string) => byId.get(id)?.name ?? '—').join(', ')} · <span className="text-muted">{t('татгалзсан эсвэл хаагдсан', 'declined or closed')}</span></li>
          ))}</ul> : <p className="text-sm text-muted">{t('Одоогоор алга.', 'None so far.')}</p>}
        </Panel>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm === 'cancel' ? t('Шатыг цуцлах уу?', 'Cancel this round?') : t('Шатыг дуусгах уу?', 'Finalize this round?')}
        tone="dark"
        confirmLabel={confirm === 'cancel' ? t('Цуцлах', 'Cancel round') : t('Дуусгах', 'Finalize')}
        onClose={() => setConfirm(null)}
        onConfirm={() => { void run('finalizeMatching', { cancel: confirm === 'cancel' }); setConfirm(null); }}
      >
        <p className="text-sm">{t('Хариу өгөөгүй саналууд хаагдана. Бүрдсэн багууд хэвээр үлдэнэ. Хэнийг ч албадан багт оруулахгүй.', 'Unanswered suggestions close. Formed teams stay. Nobody is placed in a team without consent.')}</p>
      </ConfirmDialog>
    </div>
  );
}

function Proposal({ p, byId, run, others }: { p: any; byId: Map<string, any>; run: Run; others: any[] }) {
  const { t, lang } = useLang();
  return (
    <article className="rounded-lg border border-line-strong bg-white">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="flex items-center gap-2 font-bold"><Users className="size-4" aria-hidden /> <TrackTag id={p.track as CategoryId} /> <span className="font-mono text-xs text-muted">{p.band}</span></p>
        <span className="font-mono text-sm font-bold text-orange-ink">{p.score}/100</span>
      </header>
      <ul className="divide-y divide-line">
        {p.memberIds.map((id: string) => {
          const who = byId.get(id);
          const ans = p.answers[id];
          return (
            <li key={id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
              <span className="min-w-28 font-semibold">{who?.name ?? '—'}</span>
              <span className="flex flex-wrap gap-1">{(who?.skills ?? []).map((s: string) => <SkillTag key={s} skill={s as Skill} />)}</span>
              <span className={cx('ml-auto rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-bold', ans === 'accept' ? 'bg-success-soft text-success' : ans === 'decline' ? 'bg-danger-soft text-danger' : 'bg-cream-deep text-muted')}>
                {ans === 'accept' ? t('Зөвшөөрсөн', 'Accepted') : ans === 'decline' ? t('Татгалзсан', 'Declined') : t('Хүлээгдэж буй', 'Pending')}
              </span>
              {others.length > 0 && (
                <label className="sr-only" htmlFor={`mv-${p.id}-${id}`}>{t('Шилжүүлэх', 'Move')}</label>
              )}
              <select id={`mv-${p.id}-${id}`} className="input min-h-9 w-auto py-1 text-xs" defaultValue="" onChange={(e) => { if (e.target.value) void run('moveMatchMember', { applicationId: id, fromProposalId: p.id, toProposalId: e.target.value === 'out' ? null : e.target.value }); }}>
                <option value="">{t('Гараар засах…', 'Adjust…')}</option>
                {others.map((o, i) => <option key={o.id} value={o.id}>{t(`→ Санал ${i + 1}`, `→ Suggestion ${i + 1}`)}</option>)}
                <option value="out">{t('Саналаас хасах', 'Remove from suggestion')}</option>
              </select>
            </li>
          );
        })}
      </ul>
      <p className="flex items-start gap-2 px-4 py-2.5 text-xs text-muted"><Shuffle className="mt-0.5 size-3.5 shrink-0" aria-hidden />{lang === 'mn' ? p.rationaleMn : p.rationaleEn}</p>
    </article>
  );
}
