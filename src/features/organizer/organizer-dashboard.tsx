'use client';

import { LIVE } from '@/lib/app-mode';
import { OrganizerLive } from './organizer-live';
import { Download, Eye, EyeOff, FileClock, Lock, LockOpen, Search, ShieldAlert, Unlock } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Button, cx, DemoTag, EmptyState, Metric, Panel, ProgressBar, StatusTag, TrackTag, trackSwatch } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { AFFILIATIONS, APPROVAL_GATES, CATEGORIES, EVENT } from '@/lib/demo/config';
import { affiliationMix, ageMix, byId, capacityPct, categoryDistribution, equipmentStock, judgingProgress, opsCounts, projectResult, scoreTotal } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';

import type { ApplicantStatus, CategoryId, DemoState } from '@/lib/demo/types';
import { l, pick, type Lang } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

export function OrganizerDashboard() {
  return (
    <StoreGate lines={6}>
      <Dashboard />
    </StoreGate>
  );
}

function exportCsv(s: DemoState, lang: Lang) {
  const rows = [['display_name', 'age_band', 'category', 'affiliation', 'status', 'team', 'checked_in', 'merch', 'origin']];
  for (const a of s.applicants) rows.push([a.displayName, a.ageBand, a.category, a.affiliation, a.status, pick(byId(s.teams, a.teamId)?.name, lang), a.checkIn.checkedInAt ?? '', String(a.checkIn.merch), a.origin]);
  const safeCell = (value: string) => {
    const sanitized = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + sanitized.replaceAll('"', '""') + '"';
  };
  const csv = (LIVE ? '\uFEFF' : '\uFEFF# ТУРШИЛТЫН ЗОХИОМОЛ ӨГӨГДӨЛ\n') + rows.map((row) => row.map(safeCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = LIVE ? 'htd-participants.csv' : 'htd-demo-synthetic-participants.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function Dashboard() {
  const { state, extra } = useDemo();
  const { act, notify } = useToast();
  const { t, lang } = useLang();
  const c = opsCounts(state);
  const cats = categoryDistribution(state);
  const aff = affiliationMix(state);
  const ages = ageMix(state);
  const jp = judgingProgress(state);
  const stock = equipmentStock(state);
  const loansOut = stock.reduce((a, e) => a + e.out, 0);
  const [publishOpen, setPublishOpen] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow={t('Зохион байгуулагч', 'Organizer')}
        status={<DemoTag />}
        title={t('Хяналтын самбар', 'Control dashboard')}
        lede={LIVE ? t('Бүх тоо өгөгдлийн сангаас шууд тооцоологдоно.', 'Every number is computed live from the database.') : t(
          'Доорх бүх тоо нэг demo төлөвөөс шууд тооцоологдоно — check-in, илгээлт, оноо өөрчлөгдөхөд энд шинэчлэгдэнэ. Зохион байгуулагч өөр хэрэглэгчийн өмнөөс үйлдэл хийхгүй.',
          'Every number below is computed live from one demo state — it updates as check-ins, submissions and scores change. Organizers never act on behalf of other users.',
        )}
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                exportCsv(state, lang);
                notify(LIVE ? l('Оролцогчдын CSV татагдлаа.', 'Participant CSV downloaded.') : l('Зохиомол CSV татагдлаа.', 'Synthetic CSV downloaded.'), 'success');
              }}
            >
              <Download className="size-4" aria-hidden /> {LIVE ? 'CSV' : t('Зохиомол CSV', 'Synthetic CSV')}
            </Button>
            <Button size="sm" variant={state.resultsPublished ? 'outline' : 'dark'} onClick={() => setPublishOpen(true)}>
              {state.resultsPublished ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              {state.resultsPublished ? t('Үр дүн нуух', 'Hide results') : LIVE ? t('Үр дүн нийтлэх', 'Publish results') : t('DEMO үр дүн нийтлэх', 'Publish DEMO results')}
            </Button>
          </>
        }
      />
      <ConfirmDialog
        open={publishOpen}
        title={state.resultsPublished ? t('DEMO үр дүнг нуух уу?', 'Hide the DEMO results?') : t('DEMO үр дүн нийтлэх үү?', 'Publish the DEMO results?')}
        tone="dark"
        confirmLabel={state.resultsPublished ? t('Нуух', 'Hide') : t('Нийтлэх', 'Publish')}
        onClose={() => setPublishOpen(false)}
        onConfirm={() => act(A.setResultsPublished(!state.resultsPublished))}
      >
        <p>{t('Төслийн галерейд зөвхөн ≥2 түгжигдсэн хүний үнэлгээтэй төслийн дундаж оноо харагдана. Зохиомол — бодит ялагч биш.', 'The project gallery shows average scores only for projects with ≥2 locked human reviews. Fictional — not real winners.')}</p>
        <p className="text-sm text-muted">{t(`Шүүлтийн явц: ${jp.locked}/${jp.total} түгжигдсэн.`, `Judging progress: ${jp.locked}/${jp.total} locked.`)}</p>
      </ConfirmDialog>

      {/* Figure–ground: the honest "0 real registrations" stands next to the demo count */}
      <div className="mb-6 grid gap-px overflow-hidden rounded-lg border border-line-strong bg-charcoal md:grid-cols-[1.2fr_1fr]">
        <div className="bg-paper p-5">
          <p className="eyebrow text-muted">{LIVE ? t('Өргөдөл', 'Applications') : t('DEMO бүртгэл · зохиомол', 'DEMO registrations · fictional')}</p>
          <p className="mt-1 text-6xl leading-none font-bold tabular-nums tracking-[-0.02em]">{c.demoApplications}</p>
          <p className="mt-2 text-sm text-muted">
            {t(`${c.accepted} хүлээн авсан · ${c.waitlist} хүлээлгэд · ${c.review} хянагдаж буй`, `${c.accepted} accepted · ${c.waitlist} waitlisted · ${c.review} in review`)}
          </p>
        </div>
        <div className="on-dark bg-charcoal p-5 text-on-dark">
          <p className="eyebrow text-on-dark-muted">{LIVE ? t('Багтаамж · түр', 'Capacity · provisional') : t('Бодит бүртгэл', 'Real registrations')}</p>
          <p className="mt-1 text-6xl leading-none font-bold text-orange tabular-nums tracking-[-0.02em]">{LIVE ? (extra?.capacity ?? '—') : EVENT.liveRegistrations}</p>
          <p className="mt-2 text-sm text-on-dark-muted">
            {LIVE
              ? (extra?.fixtureCount ?? 0) > 0
                ? t(`Анхаар: ${extra?.fixtureCount} зохиомол туршилтын бүртгэл орсон.`, `Note: includes ${extra?.fixtureCount} fictional test accounts.`)
                : t('Зөвшөөрөл, танхим баталгаажаагүй.', 'Permission and venue are not confirmed.')
              : t('Бүртгэл нээгдээгүй — зөвшөөрөл, аюулгүй backend шаардлагатай.', 'Registration is not open — it needs permission and a secure backend.')}
          </p>
        </div>
      </div>

      {/* KPI strip — each metric has a derivation, not a hard-coded number */}
      <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <div className="bg-paper p-5">
          <Metric label={t('Суудал (санал 80)', 'Seats (proposed 80)')} value={`${c.accepted}/${LIVE ? (extra?.capacity ?? EVENT.targetBase) : EVENT.targetBase}`} sub={`Min ${EVENT.targetMin} · stretch ${EVENT.targetStretch}`} />
          <ProgressBar value={capacityPct(c.accepted)} label={t('Суудлын дүүргэлт', 'Seat fill')} tone="orange" className="mt-3" />
        </div>
        <div className="bg-paper p-5">
          <Metric label="Check-in" value={c.checkedIn} sub={t(`${c.onSite} танхимд · ${c.checkedOut} гарсан`, `${c.onSite} on site · ${c.checkedOut} left`)} />
          <ProgressBar value={c.checkedIn} max={Math.max(c.accepted, 1)} label={t('Check-in хувь', 'Check-in rate')} tone="success" className="mt-3" />
        </div>
        <div className="bg-paper p-5">
          <Metric label={t('Баг', 'Teams')} value={c.teams} sub={t(`${c.fullTeams} дүүрэн (4/4)`, `${c.fullTeams} full (4/4)`)} />
        </div>
        <div className="bg-paper p-5">
          <Metric label={t('Шүүлт', 'Judging')} value={`${jp.pct}%`} sub={t(`${jp.locked}/${jp.total} түгжсэн · ${c.projectsSubmitted} төсөл`, `${jp.locked}/${jp.total} locked · ${c.projectsSubmitted} projects`)} />
          <ProgressBar value={jp.pct} label={t('Шүүлтийн явц', 'Judging progress')} tone="cobalt" className="mt-3" />
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-7" id="categories" title={t('Чиглэлийн хуваарилалт', 'Track distribution')} eyebrow={t('Хүлээн авсан / санал суудал', 'Accepted / proposed seats')}>
          <ul className="space-y-4">
            {cats.map((cat) => (
              <li key={cat.id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold">
                    <span aria-hidden className={cx('size-2.5 rounded-[1px]', trackSwatch[cat.id])} />
                    {cat.name}
                  </span>
                  <span className="font-mono tabular-nums">
                    {cat.people}/{cat.proposedSeats}
                  </span>
                </div>
                <div className="mt-1.5 h-3 overflow-hidden rounded-xs bg-cream-deep" role="img" aria-label={t(`${cat.name}: ${cat.people} / ${cat.proposedSeats} суудал`, `${cat.name}: ${cat.people} / ${cat.proposedSeats} seats`)}>
                  <div className={cx('h-full transition-[width] duration-200', trackSwatch[cat.id])} style={{ width: `${cat.pct}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-6 border-t border-line pt-5 sm:grid-cols-2">
            <Mix title={t('Хаанаас', 'Joining from')} data={aff.map((a) => ({ label: t(AFFILIATIONS.find((x) => x.id === a.key)!.label), n: a.n, pct: a.pct }))} />
            <Mix title={t('Насны бүлэг', 'Age band')} data={ages.map((a) => ({ label: a.key, n: a.n, pct: a.pct }))} />
          </div>
        </Panel>

        <Panel className="xl:col-span-5" id="gates" title={t('Батлах шат', 'Approval gates')} eyebrow={t('Gate B–E · бүгд хүлээгдэж буй', 'Gates B–E · all pending')} tone="dark">
          <ul className="divide-y divide-charcoal-3">
            {APPROVAL_GATES.map((g) => (
              <li key={g.id} className="flex items-start gap-3 py-3 first:pt-0">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-orange" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t(g.label)}</p>
                  <p className="text-xs text-on-dark-muted">{t(g.detail)}</p>
                </div>
                <span className="rounded-xs border border-dashed border-orange px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-orange">PENDING</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-charcoal-3 pt-4 text-sm">
            {[
              [t('Ивээн тэтгэгч', 'Sponsors'), t('Баталгаажаагүй', 'Not confirmed')],
              [t('Танхим', 'Venue'), t('Баталгаажаагүй', 'Not confirmed')],
              [t('Огноо', 'Date'), t('Баталгаажаагүй', 'Not confirmed')],
              [t('Шагналын сан', 'Prize fund'), t('Санхүүжилтээс хамаарна', 'Depends on funding')],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-on-dark-muted">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel id="fulfil" title={t('Хоол ба merch', 'Meals and merch')} eyebrow={t('Танхимд байгаа хүмүүсээс', 'From people on site')}>
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Merch" value={c.merch} sub={`${c.checkedIn} check-in`} />
            <Metric label={t('Өдөр', 'Lunch')} value={c.lunch} />
            <Metric label={t('Орой', 'Dinner')} value={c.dinner} />
          </div>
          <ProgressBar value={c.merch} max={Math.max(c.checkedIn, 1)} label={t('Merch олголт', 'Merch handed out')} tone="orange" className="mt-4" />
        </Panel>
        <Panel id="equipment" title={t('Тоног төхөөрөмж', 'Equipment')} eyebrow={t(`${loansOut} зээлд`, `${loansOut} on loan`)}>
          <ul className="space-y-2 text-sm">
            {stock.slice(0, 4).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{t(e.name)}</span>
                <span className={cx('font-mono tabular-nums', e.available === 0 && 'font-bold text-danger')}>
                  {e.available}/{e.total}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel id="deadline" title={t('Илгээлтийн хугацаа', 'Submission deadline')} eyebrow={t('DEMO түгжээ', 'DEMO lock')}>
          <p className="text-sm text-muted">{state.submissionsLocked ? t('Хаагдсан — шинэ илгээлт хүлээн авахгүй.', 'Closed — no new submissions accepted.') : t('Нээлттэй.', 'Open.')}</p>
          <Button size="sm" variant={state.submissionsLocked ? 'outline' : 'dark'} className="mt-3 w-full" onClick={() => act(A.setSubmissionsLocked(!state.submissionsLocked))}>
            {state.submissionsLocked ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
            {state.submissionsLocked ? t('Дахин нээх', 'Reopen') : t('Илгээлт хаах', 'Close submissions')}
          </Button>
        </Panel>
      </div>

      {LIVE && <OrganizerLive />}
      <JudgingTable />
      <ParticipantTable />
      <AuditLog />
    </>
  );
}

function Mix({ title, data }: { title: ReactNode; data: { label: string; n: number; pct: number }[] }) {
  const tones = ['bg-charcoal', 'bg-cobalt', 'bg-orange', 'bg-line-strong'];
  return (
    <div>
      <p className="eyebrow text-muted">{title}</p>
      <div className="mt-2 flex h-3 overflow-hidden rounded-xs" role="img" aria-label={data.map((d) => `${d.label} ${d.n}`).join(', ')}>
        {data.map((d, i) => (
          <span key={d.label} className={tones[i % tones.length]} style={{ width: `${d.pct}%` }} />
        ))}
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <span aria-hidden className={cx('size-2.5 rounded-[1px]', tones[i % tones.length])} />
            <span className="flex-1 truncate">{d.label}</span>
            <span className="font-mono tabular-nums">{d.n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function JudgingTable() {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const [target, setTarget] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const projects = state.projects.filter((p) => p.status === 'submitted');
  const targetScore = target ? byId(state.scores, target) : null;

  return (
    <Panel className="mt-6" id="judging" title={t('Шүүлтийн төлөв', 'Judging status')} eyebrow={t('Хүний оноо · зөвхөн түгжсэн нь тооцогдоно', 'Human scores · only locked ones count')} bodyClassName="p-0">
      <div className="scroll-region overflow-x-auto" role="region" aria-label={t('Шүүлтийн хүснэгт', 'Judging table')} tabIndex={0}>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-cream text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-semibold">{t('Төсөл', 'Project')}</th>
              <th scope="col" className="px-4 py-2 font-semibold">{t('Шүүгч ба оноо', 'Judges and scores')}</th>
              <th scope="col" className="px-4 py-2 font-semibold">{t('Дундаж', 'Average')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {projects.map((p) => {
              const asg = state.assignments.filter((a) => a.projectId === p.id);
              const r = projectResult(state, p.id);
              return (
                <tr key={p.id}>
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold">{t(p.title)}</p>
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <TrackTag id={p.category} /> {t(byId(state.teams, p.teamId)?.name ?? '')}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <ul className="flex flex-wrap gap-2">
                      {asg.map((a) => {
                        const sc = state.scores.find((x) => x.projectId === a.projectId && x.judgeId === a.judgeId);
                        const j = byId(state.judges, a.judgeId);
                        return (
                          <li key={a.id} className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-white py-1 pr-1 pl-2 text-xs">
                            <span className="font-semibold">{t(j?.name ?? '')}</span>
                            {a.status === 'recused' ? (
                              <StatusTag tone="neutral">{t('Татгалзсан', 'Recused')}</StatusTag>
                            ) : a.conflict ? (
                              <StatusTag tone="danger">{t('Зөрчил', 'Conflict')}</StatusTag>
                            ) : sc?.status === 'locked' ? (
                              <>
                                <StatusTag tone="success">{scoreTotal(sc)}</StatusTag>
                                <button type="button" className="grid size-8 place-items-center rounded-xs text-muted hover:bg-cream hover:text-danger" aria-label={t(`${t(j?.name ?? '')}-ийн оноог аудиттай нээх`, `Reopen ${t(j?.name ?? '')}’s score with an audit note`)}
                                  onClick={() => {
                                    setTarget(sc.id);
                                    setReason('');
                                  }}
                                >
                                  <Unlock className="size-3.5" aria-hidden />
                                </button>
                              </>
                            ) : (
                              <StatusTag tone={sc ? 'warning' : 'neutral'}>{sc ? t('Ноорог', 'Draft') : t('Эхлээгүй', 'Not started')}</StatusTag>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {r.average !== null ? (
                      <span className="text-2xl font-bold tabular-nums tracking-[-0.02em]">{r.average}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                    <span className="block text-xs text-muted">{t(`${r.lockedCount} түгжсэн`, `${r.lockedCount} locked`)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={!!target}
        title={t('Түгжсэн оноог нээх үү?', 'Reopen a locked score?')}
        confirmLabel={t('Аудиттай нээх', 'Reopen with audit')}
        confirmDisabled={reason.trim().length < 10}
        onClose={() => setTarget(null)}
        onConfirm={() => target && act(A.unlockScore(target, reason))}
      >
        <p>
          {targetScore && (
            <>
              {t(byId(state.judges, targetScore.judgeId)?.name ?? '')} · {t(byId(state.projects, targetScore.projectId)?.title ?? '')} · <strong>{scoreTotal(targetScore)}/100</strong>
            </>
          )}
        </p>
        <p className="text-sm text-muted">{t('Чимээгүй нээлт байхгүй: шалтгаан аудитын бүртгэлд үлдэнэ.', 'No silent reopening: the reason stays in the audit log.')}</p>
        <label htmlFor="unlock-reason" className="field-label text-sm">
          {t('Шалтгаан (10+ тэмдэгт)', 'Reason (10+ characters)')}
        </label>
        <textarea id="unlock-reason" className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </Panel>
  );
}

function ParticipantTable() {
  const { state } = useDemo();
  const { t } = useLang();
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const [status, setStatus] = useState<ApplicantStatus | 'all'>('all');
  const [ci, setCi] = useState<'all' | 'in' | 'out'>('all');
  const [q, setQ] = useState('');
  const rows = useMemo(
    () =>
      state.applicants.filter(
        (a) =>
          (cat === 'all' || a.category === cat) &&
          (status === 'all' || a.status === status) &&
          (ci === 'all' || (ci === 'in' ? !!a.checkIn.checkedInAt : !a.checkIn.checkedInAt)) &&
          (!q || a.displayName.toLowerCase().includes(q.toLowerCase())),
      ),
    [state.applicants, cat, status, ci, q],
  );
  const clear = () => {
    setCat('all');
    setStatus('all');
    setCi('all');
    setQ('');
  };

  return (
    <Panel className="mt-6" id="participants" title={t('Оролцогчид', 'Participants')} eyebrow={t('Зохиомол өгөгдөл', 'Fictional data')} bodyClassName="p-0">
      <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative">
          <label htmlFor="p-q" className="sr-only">
            {t('Нэрээр хайх', 'Search by name')}
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="p-q" className="input pl-9" placeholder="Builder…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label={t('Чиглэлээр шүүх', 'Filter by track')} className="input" value={cat} onChange={(e) => setCat(e.target.value as CategoryId | 'all')}>
          <option value="all">{t('Бүх чиглэл', 'All tracks')}</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label={t('Төлөвөөр шүүх', 'Filter by status')} className="input" value={status} onChange={(e) => setStatus(e.target.value as ApplicantStatus | 'all')}>
          <option value="all">{t('Бүх төлөв', 'All statuses')}</option>
          <option value="accepted">{t('Хүлээн авсан', 'Accepted')}</option>
          <option value="waitlist">{t('Хүлээлгэд', 'Waitlisted')}</option>
          <option value="review">{t('Хянагдаж буй', 'In review')}</option>
        </select>
        <select aria-label={t('Check-in-ээр шүүх', 'Filter by check-in')} className="input" value={ci} onChange={(e) => setCi(e.target.value as 'all' | 'in' | 'out')}>
          <option value="all">{t('Check-in: бүгд', 'Check-in: all')}</option>
          <option value="in">{t('Check-in хийсэн', 'Checked in')}</option>
          <option value="out">{t('Ирээгүй', 'Not arrived')}</option>
        </select>
      </div>
      <p className="px-4 pt-3 text-sm text-muted" aria-live="polite">
        {rows.length}/{state.applicants.length} {t('мөр', 'rows')}
      </p>
      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={<Search />}
            title={t('Шүүлтүүрт тохирох оролцогч алга', 'No participants match the filters')}
            action={
              <Button size="sm" variant="outline" onClick={clear}>
                {t('Шүүлтүүр арилгах', 'Clear filters')}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="scroll-region max-h-[460px] overflow-auto" role="region" aria-label={t('Оролцогчдын хүснэгт', 'Participants table')} tabIndex={0}>
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 bg-cream text-xs text-muted">
              <tr>
                {[t('Нэр', 'Name'), t('Нас', 'Age'), t('Чиглэл', 'Track'), t('Хаанаас', 'From'), t('Төлөв', 'Status'), t('Баг', 'Team'), 'Check-in'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((a) => (
                <tr key={a.id} className={cx(a.origin === 'session' && 'bg-orange-soft/40')}>
                  <td className="px-4 py-2.5 font-semibold">
                    {a.displayName}
                    {a.origin === 'session' && <span className="ml-2 text-xs font-normal text-muted">{t('(энэ сешн)', '(this session)')}</span>}
                  </td>
                  <td className="px-4 py-2.5">{a.ageBand}</td>
                  <td className="px-4 py-2.5">
                    <TrackTag id={a.category} />
                  </td>
                  <td className="px-4 py-2.5 text-muted">{t(AFFILIATIONS.find((x) => x.id === a.affiliation)?.label ?? '')}</td>
                  <td className="px-4 py-2.5">
                    <StatusTag tone={a.status === 'accepted' ? 'success' : a.status === 'waitlist' ? 'warning' : 'neutral'}>{a.status === 'accepted' ? t('Хүлээн авсан', 'Accepted') : a.status === 'waitlist' ? t('Хүлээлгэд', 'Waitlisted') : t('Хянагдаж буй', 'In review')}</StatusTag>
                  </td>
                  <td className="px-4 py-2.5">{a.teamId ? t(byId(state.teams, a.teamId)?.name ?? '—') : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{a.checkIn.checkedOutAt ? t(`гарсан ${a.checkIn.checkedOutAt}`, `left ${a.checkIn.checkedOutAt}`) : a.checkIn.checkedInAt ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function AuditLog() {
  const { state } = useDemo();
  const { t } = useLang();
  const [onlyAudit, setOnlyAudit] = useState(false);
  const AUDIT = ['lock', 'unlock', 'recuse', 'publish', 'deadline'];
  const entries = state.log.filter((x) => !onlyAudit || AUDIT.includes(x.kind)).slice(0, 25);
  return (
    <Panel
      className="mt-6"
      id="audit"
      title={t('Үйлдлийн бүртгэл', 'Activity log')}
      eyebrow={t('Аудит · энэ браузер', 'Audit · this browser')}
      actions={
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-charcoal" checked={onlyAudit} onChange={(e) => setOnlyAudit(e.target.checked)} /> {t('Зөвхөн шүүлт, нийтлэл', 'Judging and publishing only')}
        </label>
      }
    >
      {entries.length === 0 ? (
        <EmptyState icon={<FileClock />} title={t('Бүртгэл хоосон', 'The log is empty')} />
      ) : (
        <ol className="scroll-region max-h-80 space-y-1.5 overflow-auto text-sm">
          {entries.map((x) => (
            <li key={x.id} className={cx('flex gap-3 rounded-xs px-2 py-1', x.kind === 'unlock' && 'bg-danger-soft')}>
              <span className="w-11 shrink-0 font-mono text-xs leading-5 text-muted">{x.at}</span>
              <span className="w-16 shrink-0 font-mono text-[11px] leading-5 text-muted uppercase">{x.kind}</span>
              <span className="leading-5">{t(x.message)}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
