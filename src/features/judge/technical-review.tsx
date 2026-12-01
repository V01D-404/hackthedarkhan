'use client';

// Live judging aid: Claude-assisted technical observations (software, with team consent) and the equivalent
// human evidence checklist for every project type. Advisory only — a human reviewer verifies and decides.
import { Bot, CheckCircle2, FileCode2, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { cx, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { useOps, useRun } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
const EVIDENCE = [
  ['prototype_seen', 'Прототипыг биечлэн / видеогоор харсан', 'Saw the prototype in person or on video'],
  ['demo_works', 'Үзүүлэн ажилласан', 'The demo worked'],
  ['claims_checked', 'Мэдүүлсэн чадварыг шалгасан', 'Claimed capabilities were checked'],
  ['docs_present', 'Баримт бичиг / тайлбар хангалттай', 'Documentation is adequate'],
  ['safety_ok', 'Аюулгүй ажиллагааны асуудалгүй', 'No safety concerns'],
] as const;

export function TechnicalReview({ projectId, canScore }: { projectId: string; canScore: boolean }) {
  const { t } = useLang();
  const { data, reload } = useOps<any>('judge');
  const run = useRun(reload);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const p = data?.projects.find((x: any) => x.projectId === projectId);
  if (!data || !p) return null;
  const r = p.review;
  const result = r?.result;
  const software = p.kind !== 'physical';

  return (
    <div className="space-y-4">
      <section aria-labelledby="evidence-h" className="rounded-lg border border-line-strong bg-white p-4 sm:p-5">
        <h2 id="evidence-h" className="flex items-center gap-2 font-bold"><ShieldCheck className="size-5 text-orange-ink" aria-hidden /> {t('Хүний нотолгооны үнэлгээ', 'Human evidence review')}</h2>
        <p className="mt-1 text-sm text-muted">{t('Програм, техник хангамж, санаа — бүх төрлийн төсөлд ижил. Software төслийг давуу эрхгүй.', 'Same for software, hardware and concepts — no advantage for software.')}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {EVIDENCE.map(([key, mn, en]) => (
            <label key={key} className="choice">
              <input type="checkbox" disabled={!canScore} checked={!!p.evidence?.[key]} onChange={(e) => void run('setEvidence', { projectId, key, value: e.target.checked })} />
              <span className="font-semibold">{t(mn, en)}</span>
            </label>
          ))}
        </div>
      </section>

      <section aria-labelledby="ai-h" className="rounded-lg border-2 border-dashed border-cobalt/50 bg-cobalt-soft/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-h" className="flex items-center gap-2 font-bold"><Bot className="size-5 text-cobalt" aria-hidden /> {t('Claude-ийн техникийн ажиглалт', 'Claude technical observations')}</h2>
          <StatusTag tone="info">{t('Зөвлөмж · шийдвэр хүнийх', 'Advisory · humans decide')}</StatusTag>
        </div>
        {!software ? (
          <p className="mt-2 text-sm text-muted">{t('Биет бүтээлд AI код шинжилгээ хэрэглэхгүй — дээрх хүний үнэлгээг ашиглана.', 'Physical projects use the human evidence review above, not AI code analysis.')}</p>
        ) : !r || r.status !== 'complete' ? (
          <div className="mt-2 space-y-2 text-sm">
            <ul className="space-y-1 text-muted">
              <li>{p.aiConsent ? '✓' : '✗'} {t('Багийн зөвшөөрөл', 'Team consent')}</li>
              <li>{p.hasRepo ? '✓' : '✗'} {t('GitHub репозитори', 'GitHub repository')}</li>
              <li>{data.aiAvailable ? '✓' : '✗'} {t('Зохион байгуулагч идэвхжүүлсэн, API түлхүүртэй', 'Enabled by organizers, API key set')}</li>
            </ul>
            {r?.status === 'failed' && <p className="flex items-center gap-1 font-semibold text-danger"><TriangleAlert className="size-4" aria-hidden />{t('Өмнөх оролдлого амжилтгүй', 'Previous attempt failed')} ({r.error})</p>}
            <button type="button" className="btn btn-cobalt" disabled={busy || !p.aiConsent || !p.hasRepo || !data.aiAvailable} onClick={async () => { setBusy(true); await run('requestAiReview', { projectId }); setBusy(false); }} data-busy={busy || undefined}>
              <Bot className="size-4" aria-hidden /> {t('Техникийн дүгнэлт хүсэх', 'Request technical review')}
            </button>
            <p className="text-xs text-muted">{t('Зөвхөн зөвшөөрсөн файлууд (README, код, тест) илгээгдэнэ; .env, түлхүүр, lockfile, хувийн мэдээлэл хасагдана. Код ажиллуулахгүй. Хувилбар тутамд нэг удаа (кэштэй).', 'Only allow-listed files (README, code, tests) are sent; .env, keys, lockfiles and personal data are removed. No code is run. Once per revision (cached).')} · {data.model}</p>
          </div>
        ) : (
          <div className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {r.verified ? <StatusTag tone="success"><CheckCircle2 className="size-3" aria-hidden /> {t('Хүн шалгаж баталгаажуулсан', 'Verified by a reviewer')}</StatusTag> : <StatusTag tone="warning">{t('Баталгаажуулаагүй', 'Not yet verified')}</StatusTag>}
              <span className="font-mono text-xs text-muted">{r.model} · {r.at} · {t('итгэл', 'confidence')}: {result.confidence}</span>
            </div>
            {[
              [t('Архитектур', 'Architecture'), result.architecture],
              [t('Кодын чанар', 'Code quality'), result.codeQuality],
              [t('Бүрэн байдал', 'Completeness'), result.completeness],
              [t('Ажиллагааны нотолгоо', 'Evidence of functionality'), result.functionalityEvidence],
              [t('Тестийн нотолгоо', 'Testing evidence'), result.testingEvidence],
              [t('Хязгаарлалт, тодорхойгүй байдал', 'Limitations & uncertainty'), result.limitations],
            ].map(([k, v]) => <div key={k}><p className="text-xs font-bold tracking-wide text-muted uppercase">{k}</p><p className="mt-0.5 whitespace-pre-wrap">{v}</p></div>)}
            {result.claims?.length > 0 && (
              <div>
                <p className="text-xs font-bold tracking-wide text-muted uppercase">{t('Мэдүүлсэн ба харагдсан', 'Claimed vs demonstrated')}</p>
                <ul className="mt-1 space-y-1">{result.claims.map((c: any, i: number) => <li key={i}><span className={cx('mr-1 rounded-xs px-1 font-mono text-[11px] font-bold', c.status === 'demonstrated' ? 'bg-success-soft text-success' : c.status === 'partial' ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger')}>{c.status}</span>{c.claim} — <span className="text-muted">{c.evidence}</span></li>)}</ul>
              </div>
            )}
            {result.potentialDefects?.length > 0 && (
              <div>
                <p className="text-xs font-bold tracking-wide text-muted uppercase">{t('Болзошгүй алдаа', 'Potential defects')}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{result.potentialDefects.map((x: any, i: number) => <li key={i}>{x.issue} <span className="font-mono text-xs text-muted">{x.file}</span></li>)}</ul>
              </div>
            )}
            <p className="rounded-sm bg-paper px-3 py-2 font-semibold">{t('Санал болгосон дэд оноо (зөвхөн лавлагаа)', 'Suggested subscores (reference only)')}: {t('Ажиллагаа', 'Functionality')} {result.suggested.functionality}/30 · {t('Хэрэгжих боломж', 'Feasibility')} {result.suggested.feasibility}/15</p>
            <details className="text-xs text-muted"><summary className="cursor-pointer font-semibold"><FileCode2 className="mr-1 inline size-3.5" aria-hidden />{t(`Илгээсэн ${r.files.length} файл`, `${r.files.length} files sent`)}</summary><ul className="mt-1 font-mono">{r.files.map((f: any) => <li key={f.path}>{f.path} · {f.bytes}B</li>)}</ul></details>
            {!r.verified && canScore && (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run('verifyAiReview', { reviewId: r.id, note }); }}>
                <label htmlFor="verify-note" className="field-label text-sm">{t('Шалгасан тэмдэглэл (юуг баталсан / зөвшөөрөөгүй)', 'Verification note (what you confirmed or disagreed with)')}</label>
                <textarea id="verify-note" className="input" rows={2} minLength={10} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} required />
                <button className="btn btn-sm btn-dark" disabled={note.trim().length < 10}>{t('Шалгаж баталгаажуулах', 'Mark as verified')}</button>
              </form>
            )}
            {r.verified && r.verifierNote && <p className="rounded-sm border-l-2 border-success pl-3 text-xs">{r.verifierNote}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
