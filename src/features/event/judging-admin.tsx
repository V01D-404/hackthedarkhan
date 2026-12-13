'use client';
// Organizer judging panel (org «Шүүлт» tab) and the read-only standings shown before publication (admin «Дүн нийтлэх»).
// Staff-only data: provisional standings, coverage, conflicts, private feedback. Styled by the .event portal CSS.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { categoryLabels } from '@/lib/darkhan';
import { conflictLabels, judgeConflictCategories } from '@/lib/darkhan-judging';
import type { coverage, previewRoute } from '@/server/darkhan-judging';

type Coverage = Awaited<ReturnType<typeof coverage>>;
type Plan = Awaited<ReturnType<typeof previewRoute>>;
const API = '/api/v2/darkhan/judging';
const CORRECTIONS = '/api/v2/events/darkhan-os-2027/corrections';
const booth = (n: number | null) => (n ? 'booth-' + n : '—');
const category = (c: string | null) => (c && c in categoryLabels ? categoryLabels[c as keyof typeof categoryLabels] : '—');
const states = { confirmed: 'Батлагдсан', draft: 'Ноорог', empty: 'Эхлээгүй', recused: 'Хасагдсан/татгалзсан', ineligible: 'Эрхгүй болсон' } as const;

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
  return data as T;
}

export function JudgingPanel({ roundId, mode }: { roundId: string; mode: 'org' | 'admin' }) {
  const router = useRouter();
  const [data, setData] = useState<Coverage | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setData((await call<{ item: Coverage }>(API + '?view=coverage&roundId=' + encodeURIComponent(roundId))).item);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.');
    }
  }, [roundId]);
  useEffect(() => {
    let live = true;
    call<{ item: Coverage }>(API + '?view=coverage&roundId=' + encodeURIComponent(roundId))
      .then((r) => live && setData(r.item))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.'));
    return () => {
      live = false;
    };
  }, [roundId]);
  async function act(job: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await job();
      setMessage(done);
      setPlan(null);
      await load();
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  }
  const post = (body: unknown, done: string) => act(() => call(API, body), done);
  const form = (fn: (f: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    fn(new FormData(e.currentTarget));
  };

  if (error) return <p className="notice" role="alert">{error}</p>;
  if (!data) return <p>Шүүлтийн мэдээлэл ачаалж байна…</p>;
  const manage = mode === 'org';
  const open = data.round.state !== 'published';
  const complete = data.projects.filter((p) => p.complete).length;
  const blocking = data.ties.filter((t) => t.blocking && !t.ordered).length;
  const names = new Map(data.projects.map((p) => [p.projectId, booth(p.booth) + ' · ' + p.team]));
  return (
    <section aria-label="Шүүлтийн удирдлага" className="mt-8">
      <div role="status" className="sticky top-1 z-10 bg-paper font-semibold empty:hidden">{busy ? 'Түр хүлээнэ үү…' : message}</div>
      <h2>Шүүлтийн явц</h2>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          ['Төсөл', data.projects.length],
          ['Бүрэн үнэлэгдсэн', complete + '/' + data.projects.length],
          ['Шүүгч дутуу', data.projects.filter((p) => p.needed > 0).length],
          ['Шийдэх тэнцээ', blocking],
        ].map(([k, v]) => (
          <div key={k} className="rounded border border-line-strong p-2">
            <dt className="text-sm">{k}</dt>
            <dd className="font-display text-2xl font-black">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm">
        Төсөл бүрт дор хаяж {data.round.minimumJudges} батлагдсан үнэлгээ. Ноорог болон дутуу үнэлгээ дүнд орохгүй, тэгээр
        тооцогдохгүй — нийтлэхээс өмнө батлуулах эсвэл хасна.
      </p>
      <button type="button" className="secondary" onClick={() => act(load, 'Шинэчиллээ.')}>Шинэчлэх</button>

      {manage && open && (
        <details open={data.projects.some((p) => p.needed > 0)}>
          <summary>Автомат маршрут · шүүгч хуваарилах</summary>
          <p className="text-sm">
            Төсөл бүрт {data.round.minimumJudges} шүүгч, нэг шатанд 5 хүртэл шүүгч, ашиг сонирхлын зөрчил (баг, ментор,
            сургууль, бүртгэсэн зөрчил) хасагдана. Лангууны дарааллаар, ачааллыг тэнцүүлнэ.
          </p>
          <button type="button" className="secondary" disabled={busy}
            onClick={() => act(async () => setPlan((await call<{ item: Plan }>(API + '?view=route&roundId=' + encodeURIComponent(roundId))).item), 'Урьдчилсан төлөвлөгөө бэлэн.')}>
            Маршрут урьдчилан харах
          </button>
          {plan && (
            <div>
              {!plan.proposals.length && <p>Нэмэх томилгоо алга. Бүх төсөлд шаардлагатай шүүгч бий.</p>}
              <ul>
                {plan.proposals.map((p) => (
                  <li key={p.projectId}>
                    <b>{booth(p.booth)}</b> · {p.team} → {p.judges.map((j) => j.name).join(', ')}
                  </li>
                ))}
              </ul>
              {plan.shortfalls.map((s) => (
                <p key={s.projectId} className="notice">{booth(s.booth)} · {s.team}: {s.missing} шүүгч дутуу (зөрчилгүй чөлөөт шүүгч алга).</p>
              ))}
              <h3>Шүүгчийн маршрут</h3>
              <ul>
                {plan.routes.map((r) => (
                  <li key={r.judgeId}>{r.name}: {r.booths.map(booth).join(' → ') || '—'}</li>
                ))}
              </ul>
              {plan.proposals.length > 0 && (
                <button type="button" className="primary" disabled={busy}
                  onClick={() => post({ action: 'route', roundId, signature: plan.signature }, 'Томилгоо хадгалагдлаа.')}>
                  Төлөвлөгөөг батлах
                </button>
              )}
            </div>
          )}
        </details>
      )}

      {manage && (
        <details>
          <summary>Төсөл бүрийн үнэлгээ · санал</summary>
          {data.projects.map((p) => (
            <article key={p.projectId}>
              <h3>{booth(p.booth)} · {p.team}</h3>
              <p className="!my-1">{p.title} · {category(p.category)} · батлагдсан {p.valid}/{data.round.minimumJudges}
                {p.open ? ' · хүлээгдэж ' + p.open : ''}{p.needed ? ' · шүүгч дутуу ' + p.needed : ''}</p>
              <ul>
                {p.evaluations.map((e) => (
                  <li key={e.id} className="my-2">
                    <b>{e.judge}</b> · {states[e.state]}{e.points !== null ? ' · ' + e.points + '/100' : ''}{e.recusal ? ' · ' + e.recusal : ''}
                    {e.note && <span className="block whitespace-pre-wrap text-sm">Санал (зөвхөн зохион байгуулагч): {e.note}</span>}
                    {open && (e.state === 'draft' || e.state === 'empty') && (
                      <form className="!py-1" onSubmit={form((f) => post({ action: 'exclude', assignmentId: e.id, reason: String(f.get('excludeReason')).trim() }, 'Үнэлгээг хасав.'))}>
                        <label>
                          Дутуу үнэлгээг хасах шалтгаан
                          <input name="excludeReason" required minLength={3} maxLength={500} />
                        </label>
                        <button type="submit" className="secondary">Үнэлгээг хасах</button>
                      </form>
                    )}
                    {data.round.state === 'open' && e.state === 'confirmed' && (
                      <form className="!py-1" onSubmit={form((f) => act(() => call(CORRECTIONS, { assignmentId: e.id, reason: String(f.get('correctionReason')).trim() }), 'Засвар нээгдэв. Шүүгч дахин батална.'))}>
                        <label>
                          Засвар нээх шалтгаан (аудитад бүртгэнэ)
                          <input name="correctionReason" required maxLength={1000} />
                        </label>
                        <button type="submit" className="secondary">Засвар нээх</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </details>
      )}

      {manage && (
        <details>
          <summary>Ашиг сонирхлын зөрчил · {data.conflicts.length}</summary>
          <ul>
            {data.conflicts.map((c) => (
              <li key={c.id}>
                <b>{c.judge}</b> · {c.team} · {conflictLabels[c.category]}{c.note ? ' · ' + c.note : ''} · {c.byJudge ? 'шүүгч мэдэгдсэн' : 'зохион байгуулагч бүртгэсэн'}
              </li>
            ))}
          </ul>
          <form onSubmit={form((f) => post({
            action: 'record', judgeId: String(f.get('conflictJudge')), teamId: String(f.get('conflictTeam')),
            category: String(f.get('conflictCategory')), note: String(f.get('conflictNote') ?? '').trim(),
          }, 'Зөрчил бүртгэгдэж, шүүгч тухайн багаас хасагдлаа.'))}>
            <h3>Зөрчил бүртгэх</h3>
            <label>
              Шүүгч
              <select name="conflictJudge" required defaultValue="">
                <option value="" disabled>Сонгох</option>
                {data.judges.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
              </select>
            </label>
            <label>
              Баг
              <select name="conflictTeam" required defaultValue="">
                <option value="" disabled>Сонгох</option>
                {data.projects.map((p) => <option key={p.teamId} value={p.teamId}>{booth(p.booth)} · {p.team}</option>)}
              </select>
            </label>
            <label>
              Төрөл
              <select name="conflictCategory" required defaultValue="">
                <option value="" disabled>Сонгох</option>
                {judgeConflictCategories.map((c) => <option key={c} value={c}>{conflictLabels[c]}</option>)}
              </select>
            </label>
            <label>
              Тайлбар (заавал биш)
              <input name="conflictNote" maxLength={500} />
            </label>
            <button type="submit">Зөрчил бүртгэх</button>
          </form>
          {data.schools.length > 0 && (
            <>
              <h3>Шүүгчийн харьяа сургууль (нууц)</h3>
              <p className="text-sm">Зөвхөн нэг сургуулийн зөрчлийг илрүүлэхэд ашиглана. Шүүгч, баг, олон нийтэд харагдахгүй.</p>
              {data.judges.map((j) => (
                <form key={j.id + (j.school ?? '')} className="!py-1" onSubmit={form((f) => {
                  const key = String(f.get('judgeSchool'));
                  post({ action: 'school', judgeId: j.id, schoolKey: key || null }, 'Хадгаллаа.');
                })}>
                  <label>
                    {j.name}
                    <select name="judgeSchool" defaultValue={j.school ?? ''}>
                      <option value="">Сургуульгүй / тодорхойгүй</option>
                      {data.schools.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                    </select>
                  </label>
                  <button type="submit" className="secondary">Хадгалах</button>
                </form>
              ))}
            </>
          )}
        </details>
      )}

      <h2>Урьдчилсан эрэмбэ</h2>
      <p className="text-sm">
        Зөвхөн ажилтанд · нийтлэгдээгүй. Батлагдсан үнэлгээний арифметик дундаж; тэнцвэл сурагчийн бодит оролцоо, дараа нь
        ажиллагааны дундаж; дахин тэнцвэл бүртгэсэн үндэслэлтэй шийдвэр.
      </p>
      {!data.standings.length ? (
        <p>Батлагдсан үнэлгээ алга.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr><th scope="col">#</th><th scope="col">Баг</th><th scope="col">Чиглэл</th><th scope="col">Дундаж</th><th scope="col">Оролцоо</th><th scope="col">Ажиллагаа</th><th scope="col">Үнэлгээ</th></tr>
            </thead>
            <tbody>
              {data.standings.map((r) => (
                <tr key={r.projectId} className="border-t border-line-strong">
                  <td className="py-1 font-bold">{r.rank}</td>
                  <td>{names.get(r.projectId) ?? r.team}</td>
                  <td>{category(r.category ?? null)}</td>
                  <td>{r.mean.toFixed(2)}</td>
                  <td>{r.contribution.toFixed(2)}</td>
                  <td>{r.functionality.toFixed(2)}</td>
                  <td>{r.evaluations}{r.complete ? '' : ' · дутуу'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.ties.map((t) => (
        <TieGroup key={t.projectIds.join()} tie={t} names={names} manage={manage && data.round.state === 'open'} busy={busy}
          save={(ordered, reason) => post({ action: 'tie', roundId, ordered, reason }, 'Тэнцээний шийдвэр бүртгэгдлээ.')} />
      ))}
    </section>
  );
}

function TieGroup({ tie, names, manage, busy, save }: {
  tie: Coverage['ties'][number]; names: Map<string, string>; manage: boolean; busy: boolean;
  save: (ordered: string[], reason: string) => void;
}) {
  const [order, setOrder] = useState(tie.ordered ?? tie.projectIds);
  const move = (i: number, by: number) =>
    setOrder((o) => {
      const next = [...o];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  return (
    <div className="notice my-3">
      <p className="!mt-0 font-bold">
        Тэнцээ: {tie.projectIds.map((id) => names.get(id)).join(' = ')}
        {tie.blocking ? ' · финалд шалгарах эсвэл шагналд нөлөөлнө' : ' · сонголтод нөлөөлөхгүй'}
      </p>
      {tie.ordered && <p>Шийдвэр: {tie.ordered.map((id) => names.get(id)).join(' → ')} · {tie.reason}</p>}
      {!manage ? (
        !tie.ordered && tie.blocking && <p>Зохион байгуулагч хараат бус шүүгчдийн үндэслэлтэй шийдвэрийг бүртгэсний дараа нийтэлнэ.</p>
      ) : (
        <form onSubmit={(e) => {
          e.preventDefault();
          save(order, String(new FormData(e.currentTarget).get('tieReason')).trim());
        }}>
          <ol>
            {order.map((id, i) => (
              <li key={id} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{i + 1}. {names.get(id)}</span>
                <button type="button" className="secondary" disabled={i === 0} aria-label={'Дээш: ' + names.get(id)} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="secondary" disabled={i === order.length - 1} aria-label={'Доош: ' + names.get(id)} onClick={() => move(i, 1)}>↓</button>
              </li>
            ))}
          </ol>
          <label>
            Шийдвэрийн үндэслэл (хараат бус шүүгчид)
            <textarea name="tieReason" required minLength={10} maxLength={1000} defaultValue={tie.reason ?? ''} />
          </label>
          <button type="submit" disabled={busy}>Шийдвэр бүртгэх</button>
        </form>
      )}
    </div>
  );
}
