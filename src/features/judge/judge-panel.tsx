'use client';

import { LIVE } from '@/lib/app-mode';
import { TechnicalReview } from './technical-review';
import { Bot, CheckCircle2, CircleDashed, FileText, Link2, Lock, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Button, cx, DemoTag, EmptyState, Panel, ProgressBar, StatusTag, TrackTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { RUBRIC, RUBRIC_TOTAL } from '@/lib/demo/config';
import { byId, currentApplicant, judgeQueue, projectOfTeam, scoreComplete, scoreTotal, simulatedAnalysis, teamOf } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';

import type { Assignment, CriterionId, Project, Score } from '@/lib/demo/types';
import { KIND } from '@/features/projects/project-gallery';
import { l, pick, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const STATE_TAG = {
  todo: { tone: 'neutral' as const, label: l('Хүлээгдэж буй', 'To do'), icon: CircleDashed },
  draft: { tone: 'warning' as const, label: l('Ноорог', 'Draft'), icon: CircleDashed },
  locked: { tone: 'success' as const, label: l('Түгжсэн', 'Locked'), icon: Lock },
  conflict: { tone: 'danger' as const, label: l('Зөрчил', 'Conflict'), icon: ShieldAlert },
  recused: { tone: 'neutral' as const, label: l('Татгалзсан', 'Recused'), icon: UserX },
};

export function JudgePanel() {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  return (
    <>
      <PageHeader
        eyebrow={t('Шүүгч', 'Judge')}
        status={<DemoTag />}
        title={t('Үнэлгээний дараалал', 'Review queue')}
        lede={t(
          'Хүн шүүгч 5 шалгуураар бие даан үнэлнэ. Бусад шүүгчийн оноо харагдахгүй. AI симуляц оноонд 0 нөлөөтэй. Түгжсэн оноог чимээгүй өөрчлөх боломжгүй.',
          'A human judge scores 5 criteria independently. Other judges’ scores stay hidden. The AI assistance has 0 effect on scores. A locked score can never be changed silently.',
        )}
        actions={
          LIVE ? undefined : (
          <StoreGate lines={1}>
            <div>
              <label htmlFor="judge-switch" className="field-label text-sm">
                {t('Шүүгчийн дүр', 'Judge role')} <span className="font-normal text-muted">{t('(симуляц)', '(simulation)')}</span>
              </label>
              <select id="judge-switch" className="input mt-1 w-56" value={state.currentJudgeId} onChange={(e) => act(A.setJudge(e.target.value))}>
                {state.judges.map((j) => (
                  <option key={j.id} value={j.id}>
                    {t(j.name)} · {t(j.focus)}
                  </option>
                ))}
              </select>
            </div>
          </StoreGate>
          )
        }
      />
      <StoreGate>
        <Workspace key={state.currentJudgeId} />
      </StoreGate>
    </>
  );
}

function Workspace() {
  const { state } = useDemo();
  const { t } = useLang();
  const judgeId = state.currentJudgeId;
  const queue = judgeQueue(state, judgeId);
  const mine = projectOfTeam(state, teamOf(state, currentApplicant(state))?.id);
  const initial = useMemo(() => {
    const own = queue.find((q) => q.project.id === mine?.id && q.state !== 'locked');
    return (own ?? queue.find((q) => q.state === 'todo' || q.state === 'draft') ?? queue[0])?.assignment.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [selected, setSelected] = useState<string | null>(initial);
  const item = queue.find((q) => q.assignment.id === selected) ?? queue[0];
  const done = queue.filter((q) => q.state === 'locked').length;
  const active = queue.filter((q) => q.state !== 'recused' && q.state !== 'conflict').length;

  if (queue.length === 0)
    return (
      <EmptyState icon={<FileText />} title={t('Танд оноогдсон төсөл алга', 'No projects assigned to you')}>
        {t('Илгээгдсэн төсөл энэ шүүгчид хуваарилагдаагүй байна.', 'No submitted project is assigned to this judge.')}
      </EmptyState>
    );

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Queue */}
      <nav aria-label={t('Үнэлэх төслүүд', 'Projects to review')} className="xl:col-span-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="eyebrow text-muted">
            {t('Явц', 'Progress')} {done}/{active}
          </p>
        </div>
        <ProgressBar value={done} max={Math.max(active, 1)} label={t('Шүүлтийн явц', 'Judging progress')} tone="success" className="mb-3" />
        <ul className="space-y-2">
          {queue.map((q) => {
            const tag = STATE_TAG[q.state];
            const isSel = q.assignment.id === item.assignment.id;
            return (
              <li key={q.assignment.id}>
                <button
                  type="button"
                  onClick={() => setSelected(q.assignment.id)}
                  aria-current={isSel ? 'true' : undefined}
                  className={cx('w-full rounded-md border p-3 text-left transition-colors', isSel ? 'border-line-strong bg-white shadow-[inset_3px_0_0_var(--color-orange)]' : 'border-line bg-paper hover:border-line-strong')}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-sm leading-5 font-semibold">{t(q.project.title)}</span>
                    {q.state === 'locked' && <span className="font-mono text-xs font-semibold tabular-nums">{scoreTotal(q.score)}</span>}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center gap-1.5">
                    <TrackTag id={q.project.category} />
                    <StatusTag tone={tag.tone}>{t(tag.label)}</StatusTag>
                    {q.project.id === mine?.id && <StatusTag tone="live">{t('Энэ сешн', 'This session')}</StatusTag>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="xl:col-span-5">
        <Evidence project={item.project} />
      </div>
      <div className="xl:col-span-4">
        <div className="xl:sticky xl:top-[136px]">
          {item.assignment.status === 'recused' ? (
            <Panel title={t('Та татгалзсан', 'You recused')} eyebrow={t('Сонирхлын зөрчил', 'Conflict of interest')}>
              <p className="text-sm leading-6 text-muted">{t('Энэ төслийг өөр шүүгчид шилжүүлсэн. Татгалзалт аудитын бүртгэлд хадгалагдсан.', 'This project moved to another judge. The recusal is kept in the audit log.')}</p>
            </Panel>
          ) : item.assignment.conflict ? (
            <ConflictCard assignment={item.assignment} project={item.project} />
          ) : (
            <Rubric key={item.project.id} project={item.project} score={item.score} />
          )}
        </div>
      </div>
    </div>
  );
}

function Evidence({ project }: { project: Project }) {
  const { state, user } = useDemo();
  const { t } = useLang();
  const team = byId(state.teams, project.teamId);
  const sim = simulatedAnalysis(project);
  const K = KIND[project.kind];
  return (
    <div className="space-y-6">
      <Panel id="evidence" title={t(project.title)} eyebrow={`${t(team?.name ?? '')} · ${t('илгээсэн', 'submitted')} ${project.submittedAt ?? '—'}`}>
        <div className="flex flex-wrap gap-2">
          <TrackTag id={project.category} long />
          <StatusTag tone="neutral">
            <K.icon className="-my-1 size-3" aria-hidden /> {t(K.label)}
          </StatusTag>
          <DemoTag>{t('Зохиомол төсөл', 'Fictional project')}</DemoTag>
        </div>
        <dl className="mt-5 space-y-4">
          {[
            [t('Асуудал', 'Problem'), t(project.problem)],
            [t('Шийдэл', 'Solution'), t(project.solution)],
            [t('Прототипын нотолгоо', 'Prototype evidence'), t(project.evidence)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="eyebrow text-muted">{k}</dt>
              <dd className="mt-1 leading-7">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
          <div>
            <p className="eyebrow text-muted">{t('Холбоос (жишээ)', 'Links (example)')}</p>
            {project.repoUrl || project.demoUrl ? (
              <ul className="mt-1 space-y-1 font-mono text-xs break-all">
                {[project.repoUrl, project.demoUrl].filter(Boolean).map((u) => (
                  <li key={u} className="flex items-start gap-1.5">
                    <Link2 className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />
                    {u}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">{t('Байхгүй', 'None')} — {project.kind === 'physical' ? t('биет төсөлд шаардлагагүй', 'not needed for physical projects') : t('холбоосгүй', 'no link')}</p>
            )}
          </div>
          <div>
            <p className="eyebrow text-muted">{t('Нотолгооны файл', 'Evidence files')}</p>
            {LIVE && project.privateFiles?.length ? (
              <ul className="mt-1 space-y-1">{project.privateFiles.map((file) => <li key={file.id}><a className="link-underline" href={`/api/uploads/${file.id}`}>{file.name}</a></li>)}</ul>
            ) : project.mockFiles.length ? (
              <ul className="mt-1 space-y-1 text-xs">
                {project.mockFiles.map((f) => (
                  <li key={pick(f, 'en')} className="flex items-center gap-1.5">
                    <FileText className="size-3.5 text-muted" aria-hidden />
                    {t(f)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">—</p>
            )}
          </div>
        </div>
        <div className="mt-4 rounded-sm bg-cream p-3 text-sm">
          <p>
            <strong>{t('AI мэдүүлэг', 'AI declaration')}:</strong>{' '}
            {project.aiUse === 'none' ? t('Ашиглаагүй', 'Not used') : project.aiUse === 'assist' ? t('Туслах байдлаар', 'As an assistant') : t('Их хэмжээгээр', 'Significantly')}
            {t(project.aiDetail) && ` — ${t(project.aiDetail)}`}
          </p>
          <p className="mt-1">
            <strong>{t('Өмнөх ажил', 'Prior work')}:</strong> {project.priorWork ? t(project.priorWorkDetail) : t('Мэдүүлээгүй', 'None declared')}
          </p>
        </div>
      </Panel>

      {/* Clearly separated region: the demo simulation never touches the human score */}
      {LIVE ? <TechnicalReview projectId={project.id} canScore={!!user?.roles.includes('judge')} /> : (
      <section aria-labelledby="ai-sim-h" className="rounded-lg border-2 border-dashed border-cobalt/50 bg-cobalt-soft/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-sim-h" className="flex items-center gap-2 font-bold">
            <Bot className="size-5 text-cobalt" aria-hidden /> {LIVE ? t('Автомат шалгах хуудас', 'Automatic checklist') : t('AI техникийн шинжилгээ', 'AI technical analysis')}
          </h2>
          <StatusTag tone="info">{LIVE ? t('Оноонд нөлөөгүй', 'No effect on score') : t('DEMO симуляц', 'DEMO simulation')}</StatusTag>
        </div>
        <p className="mt-1 text-sm text-muted">{t('Тодорхой дүрмээр гаргасан, тайлбартай туслах тэмдэглэл. Жинхэнэ AI API, код ажиллуулалт байхгүй.', 'Explained helper notes produced by fixed rules. No real AI API and no code is run.')}</p>
        <ul className="mt-3 divide-y divide-cobalt/20">
          {sim.checks.map((c) => (
            <li key={pick(c.label, 'en')} className="py-2 text-sm">
              <p className="flex justify-between gap-2">
                <span className="font-semibold">{t(c.label)}</span>
                <span className="font-mono text-xs">{t(c.result)}</span>
              </p>
              <p className="text-xs text-muted">{t(c.detail)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-center justify-between rounded-sm bg-paper px-3 py-2 text-sm font-semibold">
          {t('Онооны нөлөө', 'Effect on score')}
          <span className="text-2xl font-bold tabular-nums tracking-[-0.02em]">{sim.pointsContributed}</span>
        </p>
      </section>
      )}
    </div>
  );
}

function ConflictCard({ assignment, project }: { assignment: Assignment; project: Project }) {
  const { act } = useToast();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <Panel title={t('Сонирхлын зөрчил', 'Conflict of interest')} eyebrow={t('Үнэлэх боломжгүй', 'Cannot score')}>
      <div className="flex gap-3 rounded-md border border-danger/40 bg-danger-soft p-4 text-danger">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="text-sm leading-6 font-medium">{t(assignment.conflict ?? '')}</p>
      </div>
      <p className="mt-4 text-sm leading-6 text-muted">{t('Шударга байдлын үүднээс энэ төслөөс татгалзаж, өөр шүүгчид шилжүүлнэ. Оноо оруулах талбар хаалттай.', 'For fairness you recuse from this project and it moves to another judge. Score fields are closed.')}</p>
      <Button variant="danger" className="mt-4 w-full" onClick={() => setOpen(true)}>
        <UserX className="size-4" aria-hidden /> {t('Татгалзах (recuse)', 'Recuse')}
      </Button>
      <ConfirmDialog open={open} title={t('Төслөөс татгалзах уу?', 'Recuse from this project?')} confirmLabel={t('Татгалзах', 'Recuse')} onClose={() => setOpen(false)} onConfirm={() => act(A.recuse(assignment.id))}>
        <p>
          {t(
            `“${t(project.title)}” төслөөс татгалзана. Үлдсэн шүүгчээс нэгийг автоматаар томилж, аудитын бүртгэлд тэмдэглэнэ.`,
            `You will recuse from “${t(project.title)}”. One of the remaining judges is assigned automatically and the audit log records it.`,
          )}
        </p>
      </ConfirmDialog>
    </Panel>
  );
}

function Rubric({ project, score }: { project: Project; score: Score | null }) {
  const { state } = useDemo();
  const { act, notify } = useToast();
  const { t, lang } = useLang();
  const judgeId = state.currentJudgeId;
  const locked = score?.status === 'locked';
  const [raw, setRaw] = useState<Record<CriterionId, string>>(() => Object.fromEntries(RUBRIC.map((r) => [r.id, score?.criteria[r.id]?.toString() ?? ''])) as Record<CriterionId, string>);
  const [errs, setErrs] = useState<Partial<Record<CriterionId, L>>>({});
  const [note, setNote] = useState(() => pick(score?.note ?? '', lang));
  const [verified, setVerified] = useState(locked);
  const [confirm, setConfirm] = useState(false);


  const onChange = (id: CriterionId, max: number, v: string) => {
    setRaw((x) => ({ ...x, [id]: v }));
    if (v.trim() === '') {
      setErrs((e) => ({ ...e, [id]: undefined }));
      act(A.setCriterion(project.id, judgeId, id, null));
      return;
    }
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > max) {
      setErrs((e) => ({ ...e, [id]: l(`0–${max} хооронд бүхэл тоо`, `Whole number from 0 to ${max}`) }));
      return;
    }
    setErrs((e) => ({ ...e, [id]: undefined }));
    act(A.setCriterion(project.id, judgeId, id, n));
  };

  const total = scoreTotal(score);
  const complete = scoreComplete(score) && !Object.values(errs).some(Boolean);
  const canLock = complete && note.trim().length >= 10 && verified && !locked;

  return (
    <Panel
      id="rubric"
      title={t('Хүний үнэлгээ', 'Human review')}
      eyebrow={t(byId(state.judges, judgeId)?.name ?? '')}
      actions={locked ? <StatusTag tone="success">{t('Түгжсэн', 'Locked')} {score?.lockedAt}</StatusTag> : <StatusTag tone="warning">{t('Ноорог', 'Draft')}</StatusTag>}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!canLock) {
            notify(
              !complete
                ? l('5 шалгуурыг бүгдийг зөв бөглөнө үү.', 'Fill in all 5 criteria correctly.')
                : note.trim().length < 10
                  ? l('Тайлбар 10-аас доошгүй тэмдэгт.', 'The note needs at least 10 characters.')
                  : l('Прототипыг биечлэн шалгасныг баталгаажуулна уу.', 'Confirm that you checked the prototype in person.'),
              'error',
            );
            return;
          }
          setConfirm(true);
        }}
      >
        <fieldset disabled={locked} className="space-y-3">
          <legend className="sr-only">{t('5 шалгуурын оноо', 'Scores for 5 criteria')}</legend>
          {RUBRIC.map((r) => {
            const v = score?.criteria[r.id] ?? null;
            return (
              <div key={r.id} className="rounded-sm border border-line bg-white p-3">
                <div className="flex items-center gap-3">
                  <label htmlFor={`c-${r.id}`} className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{t(r.label)}</span>
                    <span className="block text-xs text-muted">{t(r.hint)}</span>
                  </label>
                  <div className="flex items-baseline gap-1">
                    <input
                      id={`c-${r.id}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={r.max}
                      step={1}
                      value={raw[r.id]}
                      onChange={(e) => onChange(r.id, r.max, e.target.value)}
                      aria-invalid={errs[r.id] ? true : undefined}
                      aria-describedby={errs[r.id] ? `c-${r.id}-err` : undefined}
                      className="input w-[4.5rem] text-center font-mono text-lg font-semibold"
                    />
                    <span className="font-mono text-sm text-muted">/{r.max}</span>
                  </div>
                </div>
                <ProgressBar value={v ?? 0} max={r.max} label={t(`${r.label.mn} оноо`, `${r.label.en} score`)} tone="charcoal" className="mt-2 h-1" />
                {errs[r.id] && (
                  <p id={`c-${r.id}-err`} className="field-error mt-1">
                    {t(errs[r.id]!)}
                  </p>
                )}
              </div>
            );
          })}

          <div>
            <label htmlFor="note" className="field-label text-sm">
              {t('Тайлбар (багт өгөх санал)', 'Note (feedback for the team)')} <span className="text-danger" aria-hidden>*</span>
            </label>
            <textarea
              id="note"
              className="input mt-1 min-h-20"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                act(A.setScoreNote(project.id, judgeId, e.target.value));
              }}
            />
          </div>

          <label className="choice">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            <span>
              <span className="flex items-center gap-1.5 font-semibold">
                <UserCheck className="size-4 text-success" aria-hidden /> {t('Прототипыг биечлэн үзэж шалгасан', 'I checked the prototype in person')}
              </span>
              <span className="mt-0.5 block text-xs text-muted">{t('Хүний баталгаажуулалт — AI туслах хэрэгсэл үүнийг орлохгүй.', 'Human verification — AI assistance never replaces it.')}</span>
            </span>
          </label>
        </fieldset>

        {/* Total is always visible and computed, never typed */}
        <div className="mt-4 flex items-center justify-between rounded-md bg-charcoal px-4 py-3 text-paper" aria-live="polite">
          <span className="text-sm font-semibold">{t('Нийт оноо', 'Total score')}</span>
          <span className="text-4xl leading-none font-bold tabular-nums tracking-[-0.02em]">
            {total}
            <span className="text-lg text-on-dark-muted">/{RUBRIC_TOTAL}</span>
          </span>
        </div>

        {locked ? (
          <div className="mt-4 rounded-md border border-success/40 bg-success-soft p-3 text-sm text-success">
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="size-4" aria-hidden /> {t('Түгжигдсэн', 'Locked')}
            </p>
            <p className="mt-1 text-charcoal">
              {t('Өөрчлөх бол зохион байгуулагч шалтгаан бичиж аудитын бүртгэлтэйгээр нээнэ.', 'To change it, an organizer writes a reason and reopens it with an audit entry.')}{' '}
              <Link href="/organizer#audit" className="font-semibold underline underline-offset-2">
                {t('Аудит', 'Audit')}
              </Link>
            </p>
          </div>
        ) : (
          <button type="submit" className="btn btn-primary mt-4 w-full" aria-disabled={!canLock ? 'true' : undefined}>
            <Lock className="size-4" aria-hidden /> {t('Оноо түгжих', 'Lock score')}
          </button>
        )}
      </form>
      {LIVE && !locked && <DeclareConflict projectId={project.id} />}
      <ConfirmDialog
        open={confirm}
        title={t('Оноог түгжих үү?', 'Lock this score?')}
        tone="dark"
        confirmLabel={t(`${total}/100 түгжих`, `Lock ${total}/100`)}
        onClose={() => setConfirm(false)}
        onConfirm={() => act(A.lockScore(project.id, judgeId))}
      >
        <p>
          “{t(project.title)}” — <strong>{total}/100</strong>. {t('Түгжсэний дараа та өөрөө өөрчлөх боломжгүй.', 'Once locked, you cannot change it yourself.')}
        </p>
        <p className="text-sm text-muted">{t('AI туслах хэрэгсэл: оноонд нөлөөгүй.', 'AI assistance: no effect on score.')}</p>
      </ConfirmDialog>
    </Panel>
  );
}

/** Live mode: a judge can declare a conflict of interest at any time before locking; scoring then closes. */
function DeclareConflict({ projectId }: { projectId: string }) {
  const { act } = useToast();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <button type="button" className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-muted underline underline-offset-2 hover:text-danger" onClick={() => setOpen(true)}>
        <ShieldAlert className="size-3.5" aria-hidden /> {t('Сонирхлын зөрчил мэдүүлэх', 'Declare a conflict of interest')}
      </button>
      <ConfirmDialog open={open} title={t('Сонирхлын зөрчил мэдүүлэх үү?', 'Declare a conflict of interest?')} confirmLabel={t('Мэдүүлэх', 'Declare')} confirmDisabled={reason.trim().length < 10} onClose={() => setOpen(false)} onConfirm={() => void act(A.declareConflict(projectId, reason.trim()))}>
        <p className="text-sm text-muted">{t('Мэдүүлсний дараа энэ төслийг үнэлэх боломжгүй болно.', 'After declaring, you can no longer score this project.')}</p>
        <label htmlFor="conflict-reason" className="field-label text-sm">
          {t('Шалтгаан (10+ тэмдэгт)', 'Reason (10+ characters)')}
        </label>
        <textarea id="conflict-reason" className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </>
  );
}
