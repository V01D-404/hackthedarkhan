'use client';
import { sound } from '@/components/motion/sound';
// Mobile-first judge desk for the EXPO floor: search own assignments, score five criteria with steppers/sliders,
// save drafts, review → confirm (locks), declare a conflict. Styled by the .event portal CSS.
import { useEffect, useId, useMemo, useState } from 'react';
import type { Desk } from '@/server/darkhan-view';
import {
  clamp, conflictLabels, criterionMax, criterionPoints, judgeConflictCategories, matchesWork, type ScoreScale,
} from '@/lib/darkhan-judging';

type JudgeData = Extract<Desk, { role: 'judge' }>;
type Work = JudgeData['work'][number];
/** The portal's action helper (structural, so this file does not depend on portal internals). */
type Actions = {
  busy: boolean;
  set: (message: string) => void;
  run: (job: () => Promise<string | void>, to?: string) => Promise<void>;
};

const API = '/api/v2/darkhan/judging';
const EVENT_API = '/api/v2/events/darkhan-os-2027/';
async function call(path: string, payload: unknown, method: string) {
  const res = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
  return data;
}
const boothName = (n: number | null) => (n ? 'booth-' + n : 'Лангуугүй');
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
type Values = Record<string, number | ''>;
const totalOf = (w: Work, values: Values) =>
  w.criteria.reduce((sum, c) => sum + (values[c.key] === '' || values[c.key] === undefined ? 0 : criterionPoints(w.scale as ScoreScale, c.weight, values[c.key] as number)), 0);
function stateOf(w: Work) {
  if (w.recusal) return 'Татгалзсан';
  if (w.lockedAt) return 'Батлагдсан';
  if (w.values && Object.keys(w.values).length) return 'Ноорог';
  return 'Үнэлээгүй';
}

export function JudgeDesk({ d, a }: { d: JudgeData; a: Actions }) {
  const [q, search] = useState('');
  const [server, setServer] = useState<{ q: string; ids: Set<string> } | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const roundId = d.round?.id;
  // Server-side search over the judge's own assignments; the instant client filter stays in front of it.
  useEffect(() => {
    const text = q.trim();
    if (!roundId || !text) return;
    const timer = setTimeout(() => {
      fetch(API + '?view=work&roundId=' + encodeURIComponent(roundId) + '&q=' + encodeURIComponent(text), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.items) setServer({ q: text, ids: new Set((data.items as Work[]).map((w) => w.assignmentId)) });
        })
        .catch(() => undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [q, roundId]);
  const shown = useMemo(() => {
    const text = q.trim();
    return d.work
      .filter((w) => matchesWork(text, { booth: w.booth, team: w.team, title: w.submission?.title }))
      .filter((w) => !text || !server || server.q !== text || server.ids.has(w.assignmentId))
      .sort((x, y) => (x.booth ?? 1e9) - (y.booth ?? 1e9));
  }, [d.work, q, server]);
  const count = (label: string) => d.work.filter((w) => stateOf(w) === label).length;
  if (!d.round) return <p>Танд шүүх төсөл хуваарилаагүй байна.</p>;
  return (
    <>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Үнэлгээний явц">
        {[['Үлдсэн', count('Үнэлээгүй') + count('Ноорог')], ['Ноорог', count('Ноорог')], ['Батлагдсан', count('Батлагдсан')], ['Татгалзсан', count('Татгалзсан')]].map(([k, v]) => (
          <div key={k} className="rounded border border-line-strong p-2">
            <dt className="text-sm">{k}</dt>
            <dd className="font-display text-2xl font-black">{v}</dd>
          </div>
        ))}
      </dl>
      {d.round.state !== 'open' && <p className="notice">{d.round.state === 'published' ? 'Энэ шатны дүн нийтлэгдсэн.' : 'Шүүлт хараахан нээгдээгүй.'}</p>}
      <label>
        Лангуу, төсөл эсвэл багийн нэр
        <input type="search" value={q} placeholder="12, booth-12 эсвэл нэр" onChange={(e) => search(e.target.value)} />
      </label>
      <p aria-live="polite" className="text-sm">{q.trim() ? shown.length + ' илэрц' : d.work.length + ' төсөл танд хуваарилагдсан'}</p>
      {!shown.length && <p>Илэрц олдсонгүй. Зөвхөн танд хуваарилсан төслүүд харагдана.</p>}
      {shown.map((w) => (
        <Card key={w.assignmentId + String(w.lockedAt) + String(w.recusal)} w={w} a={a}
          open={opened === w.assignmentId || shown.length === 1}
          toggle={() => setOpened(opened === w.assignmentId ? null : w.assignmentId)} />
      ))}
    </>
  );
}

function Card({ w, a, open, toggle }: { w: Work; a: Actions; open: boolean; toggle: () => void }) {
  const panel = useId();
  const status = stateOf(w);
  return (
    <article aria-labelledby={panel + '-h'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={panel + '-h'} className="!my-0">
          <span className="text-orange">{boothName(w.booth)}</span> · {w.team}
        </h2>
        <span className="rounded border px-2 py-1 text-sm font-bold">{status}</span>
      </div>
      {w.submission && <p className="!my-1 font-semibold">{w.submission.title}</p>}
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={toggle}>
        {open ? 'Хураах' : status === 'Батлагдсан' || status === 'Татгалзсан' ? 'Харах' : 'Үнэлэх'}
      </button>
      {open && (
        <div id={panel}>
          {w.recusal ? (
            <p className="notice">Та энэ багаас татгалзсан: {w.recusal}</p>
          ) : (
            <>
              {w.submission && (
                <details>
                  <summary>Төслийн тайлбар</summary>
                  <p className="whitespace-pre-wrap">{w.submission.summary}</p>
                </details>
              )}
              {w.lockedAt ? <Locked w={w} /> : w.state !== 'open' ? <p>Шүүлт хаалттай.</p> : <Scoring w={w} a={a} />}
            </>
          )}
        </div>
      )}
    </article>
  );
}

function Locked({ w }: { w: Work }) {
  const values = (w.values ?? {}) as Values;
  return (
    <>
      <Summary w={w} values={values} />
      <p className="notice">Үнэлгээ баталгаажиж түгжигдсэн. Засвар шаардлагатай бол зохион байгуулагчид хандана уу.</p>
    </>
  );
}

function Summary({ w, values }: { w: Work; values: Values }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
      {w.criteria.map((c) => (
        <div key={c.key} className="contents">
          <dt>{c.label}</dt>
          <dd className="text-right font-bold tabular-nums">
            {values[c.key] === '' || values[c.key] === undefined ? '—' : fmt(criterionPoints(w.scale as ScoreScale, c.weight, values[c.key] as number))} / {c.weight}
          </dd>
        </div>
      ))}
      <dt className="font-display text-xl font-black">Нийт</dt>
      <dd className="text-right font-display text-xl font-black tabular-nums">{fmt(totalOf(w, values))} / 100</dd>
    </dl>
  );
}

function Scoring({ w, a }: { w: Work; a: Actions }) {
  const scale = w.scale as ScoreScale;
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(w.criteria.map((c) => [c.key, w.values?.[c.key] ?? ''])));
  const [note, setNote] = useState(w.note ?? '');
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const id = useId();
  const filled = w.criteria.filter((c) => values[c.key] !== '').length;
  const complete = filled === w.criteria.length;
  const put = (key: string, raw: string | number, max: number) =>
    setValues((v) => ({ ...v, [key]: raw === '' ? '' : clamp(Number(raw), max) }));
  const payload = (finalize: boolean) => ({
    assignmentId: w.assignmentId, note: note.trim(), finalize,
    values: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '')),
  });
  const saveDraft = () => a.run(async () => {
    await call(EVENT_API + 'judge-work', payload(false), 'PUT');
    return 'Ноорог хадгалагдлаа. Дараа үргэлжлүүлж болно (дүнд тооцогдохгүй).';
  });

  if (step === 'review')
    return (
      <form
        aria-labelledby={id + '-review'}
        onSubmit={(e) => {
          e.preventDefault();
          if (!complete) return a.set('Бүх шалгуурт оноо өгнө үү.');
          a.run(async () => {
            await call(EVENT_API + 'judge-work', payload(true), 'PUT');
            return 'Үнэлгээ баталгаажиж түгжигдлээ.';
          });
        }}
      >
        <h3 id={id + '-review'}>Үнэлгээг шалгах</h3>
        <Summary w={w} values={values} />
        {note.trim() && <p className="whitespace-pre-wrap text-sm">Санал: {note.trim()}</p>}
        <label>
          <input type="checkbox" required /> Энэ багтай ашиг сонирхлын зөрчилгүй. Оноо эцсийнх бөгөөд батласны дараа өөрчлөхгүй.
        </label>
        <button type="button" className="secondary" onClick={() => setStep('edit')}>Засах</button>
        <button type="submit">Батлаад түгжих</button>
      </form>
    );

  return (
    <>
      <form
        aria-label="Оноо өгөх"
        onSubmit={(e) => {
          e.preventDefault();
          saveDraft();
        }}
      >
        {w.criteria.map((c) => {
          const max = criterionMax(scale, c.weight);
          const v = values[c.key];
          return (
            <fieldset key={c.key} className="my-3 min-w-0 border-t border-line-strong pt-2">
              <legend className="font-semibold">
                {c.label} · <span className="whitespace-nowrap">{scale === 'points' ? max + ' оноо' : '0–10 · жин ' + c.weight}</span>
              </legend>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={c.label + ' хасах'} onClick={() => { put(c.key, v === '' ? 0 : v - 1, max); sound('back'); }}>−</button>
                <input
                  type="number" inputMode="numeric" min={0} max={max} step={1} aria-label={c.label + ', 0–' + max}
                  className="!mt-0 !w-24 text-center text-xl font-bold tabular-nums" value={v}
                  onChange={(e) => put(c.key, e.target.value, max)}
                />
                <span aria-hidden className="tabular-nums">/ {max}</span>
                <button type="button" aria-label={c.label + ' нэмэх'} onClick={() => { put(c.key, v === '' ? 1 : v + 1, max); sound('next'); }}>+</button>
              </div>
              <input
                type="range" min={0} max={max} step={1} value={v === '' ? 0 : v} aria-label={c.label + ' гулсуур'}
                className="!border-0 !p-0" onChange={(e) => put(c.key, e.target.value, max)}
              />
            </fieldset>
          );
        })}
        <label>
          Санал (заавал биш · зөвхөн зохион байгуулагчид харна)
          <textarea maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p aria-live="polite" className="sticky bottom-0 z-10 bg-paper py-2 font-display text-2xl font-black tabular-nums">
          Нийт {fmt(totalOf(w, values))} / 100 <span className="text-base font-semibold">· {filled}/{w.criteria.length} шалгуур</span>
        </p>
        <button type="submit" className="secondary">Ноорог хадгалах</button>
        <button type="button" className="primary" onClick={() => (complete ? setStep('review') : a.set('Бүх шалгуурт оноо өгсний дараа шалгана уу. Ноорог хадгалж болно.'))}>
          Үнэлгээ шалгах
        </button>
      </form>
      <details>
        <summary>Ашиг сонирхлын зөрчил мэдэгдэх</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            a.run(async () => {
              await call(API, { action: 'declare', assignmentId: w.assignmentId, category: String(f.get('category')), note: String(f.get('conflictNote') ?? '').trim() }, 'POST');
              return 'Зөрчил бүртгэгдэж, та энэ багаас татгалзлаа.';
            });
          }}
        >
          <label>
            Шалтгаан
            <select name="category" required defaultValue="">
              <option value="" disabled>Сонгох</option>
              {judgeConflictCategories.map((c) => <option key={c} value={c}>{conflictLabels[c]}</option>)}
            </select>
          </label>
          <label>
            Тайлбар (заавал биш)
            <textarea name="conflictNote" maxLength={500} />
          </label>
          <button type="submit">Шүүхээс татгалзах</button>
        </form>
      </details>
    </>
  );
}
