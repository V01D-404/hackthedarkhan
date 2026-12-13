'use client';
// HTD 2027 teams + mentors UI: builder discovery/invitations/suggestions, organizer suggestions + mentor auto-assign +
// coverage + channel reports, mentor team list, and the supervised team channel. Data and rules live on the server
// (src/server/darkhan-teams.ts); this file only renders and posts. Styled by the .event portal CSS.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { sound } from '@/components/motion/sound';
import { ArrowUpRight } from 'lucide-react';
import { Places } from './visuals';
import { useRouter } from 'next/navigation';
import { DARKHAN, categoryLabels, skills } from '@/lib/darkhan';
import type { TeamsAction } from '@/lib/teams-contract';
import type { builderView, mentorView, orgView, planView } from '@/server/darkhan-teams';

type Builder = Awaited<ReturnType<typeof builderView>>;
type Org = Awaited<ReturnType<typeof orgView>>;
type Plan = Awaited<ReturnType<typeof planView>>;
type MentorData = Awaited<ReturnType<typeof mentorView>>;
type Category = keyof typeof categoryLabels;

const API = '/api/v2/darkhan/teams';
const failed = 'Үйлдэл амжилтгүй. Дахин оролдоно уу.';
const cat = (c: string | null | undefined) => (c && c in categoryLabels ? categoryLabels[c as Category] : 'Чиглэл сонгоогүй');
const list = (v: readonly string[]) => (v.length ? v.join(', ') : '—');
const answers = { pending: 'Хүлээгдэж байна', accepted: 'Зөвшөөрсөн', declined: 'Татгалзсан' } as const;
const states = { pending: 'Хариу хүлээж байна', formed: 'Баг бүрдсэн', cancelled: 'Цуцлагдсан' } as const;
const reasons: Record<string, string> = {
  declined: 'Гишүүн татгалзсан',
  withdrawn: 'Зохион байгуулагч буцаасан',
  member_unavailable: 'Гишүүн өөр багт орсон',
  team_limit: '40 багийн хязгаар',
  team_name: 'Нэр давхцсан',
  team_full: 'Хэт олон гишүүн',
};

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message?.mn ?? failed);
  return data as T;
}
const read = <T,>(view: string) => call<{ item: T }>(API + '?view=' + view).then((r) => r.item);
const post = <T = unknown,>(action: TeamsAction) => call<{ item: T }>(API, 'POST', action).then((r) => r.item);

/** Loads one view; `reload` for event handlers. State is only set from promise callbacks. */
function useView<T>(view: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setData(await read<T>(view));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : failed);
    }
  }, [view]);
  useEffect(() => {
    let live = true;
    read<T>(view).then(
      (d) => live && setData(d),
      (e) => live && setError(e instanceof Error ? e.message : failed),
    );
    return () => {
      live = false;
    };
  }, [view]);
  return { data, error, reload };
}

/** Busy flag + status message around one action, then reloads this view and the server-rendered portal. */
function useRun(reload: () => Promise<void>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async (job: () => Promise<unknown>, done = 'Хадгаллаа.') => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await job();
      sound('saved');
      setMessage(done);
      await reload();
      router.refresh();
    } catch (e) {
      sound('error');
      setMessage(e instanceof Error ? e.message : failed);
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, run };
}

function Frame({ error, loading, retry, children }: { error: string; loading: boolean; retry: () => void; children: ReactNode }) {
  if (error && loading)
    return (
      <p role="alert">
        {error}{' '}
        <button type="button" onClick={retry}>
          Дахин ачаалах
        </button>
      </p>
    );
  if (loading) return <p role="status">Ачаалж байна…</p>;
  return <>{children}</>;
}
function Status({ text }: { text: string }) {
  return (
    <p role="status" className="font-semibold empty:hidden">
      {text}
    </p>
  );
}

// ───────────── builder ─────────────

export function BuilderTeams() {
  const { data, error, reload } = useView<Builder>('builder');
  const { busy, message, run } = useRun(reload);
  const [q, setQ] = useState('');
  const [channel, setChannel] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'matches'>();
  const teams = data?.discover ?? [];
  const matches = data?.recommendations ?? [];
  const recommended = filter ? filter === 'matches' : matches.length > 0;
  // Keep the server's ordering and explanations. Discovery supplies the actionable cards.
  const ranked = matches.flatMap(({ teamId }) => teams.filter((team) => team.id === teamId));
  const results = (recommended ? ranked : teams).filter((team) =>
    [team.name, ...team.wanted, cat(team.category)].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  const op = (body: unknown) => call(`/api/v2/events/${DARKHAN}/operations`, 'PUT', body);
  return (
    <Frame error={error} loading={!data} retry={reload}>
      {data && (
        <section aria-labelledby="team-tools" className="min-w-0">
          <h2 id="team-tools">{data.mine ? 'Багийн ажил' : 'Надад тохирох баг олох'}</h2>
          <p>
            Баг · {data.formed}/{data.limit} · Багт 1–{data.max} хүн. Та зөвхөн өөрөө баталгаажуулсны дараа багт нэгдэнэ.
          </p>
          <Status text={message} />
          <fieldset disabled={busy} className="min-w-0">
            {!data.mine ? (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={data.visible}
                    onChange={(e) => {
                      const visible = e.target.checked;
                      run(() => post({ action: 'visible', visible }), visible ? 'Таныг баг хайж буй жагсаалтад харууллаа.' : 'Жагсаалтаас нууллаа.');
                    }}
                  />{' '}
                  Намайг баг хайж буй сурагчдын жагсаалтад харуулах
                </label>
                <p className="text-sm">
                  {data.visibleByPlan ? 'Бүртгэлдээ «Баг хайж байна» гэж сонгосон тул харагдаж байна. ' : ''}
                  Ахлагч болон зохион байгуулагчид зөвхөн таны дугаар ({'№ ' + (data.queue ?? '—')}) ба ур чадварыг ({data.skill ?? '—'}) харна.
                  Нэр, сургууль, холбоо барих мэдээлэл харагдахгүй.
                </p>
                {data.suggestions.length > 0 && (
                  <>
                    <h3>Зохион байгуулагчийн санал болгосон баг</h3>
                    {data.suggestions.map((sg) => {
                      const me = sg.members.find((m) => m.me);
                      return (
                        <article key={sg.id} aria-label={sg.name}>
                          <h4>
                            {sg.name} · {states[sg.state]}
                          </h4>
                          <p>
                            {cat(sg.category)}
                            {sg.reason ? ' · ' + (reasons[sg.reason] ?? sg.reason) : ''}
                          </p>
                          <ul>
                            {sg.members.map((m) => (
                              <li key={m.label + m.skill}>
                                {m.label} · {m.skill || '—'} {m.captain ? '· Ахлагч' : ''} {m.me ? '(Та)' : ''} · {answers[m.answer]}
                              </li>
                            ))}
                          </ul>
                          {sg.state === 'pending' && (
                            <>
                              <p className="text-sm">Бүх гишүүн зөвшөөрсний дараа баг бүрдэнэ. Нэг хүн татгалзвал санал цуцлагдана.</p>
                              {me?.answer !== 'accepted' && (
                                <button
                                  type="button"
                                  className="primary"
                                  onClick={() => run(() => post({ action: 'answer', suggestionId: sg.id, accept: true }), 'Зөвшөөрлөө.')}
                                >
                                  Багт орохыг зөвшөөрөх
                                </button>
                              )}{' '}
                              <button type="button" onClick={() => run(() => post({ action: 'answer', suggestionId: sg.id, accept: false }), 'Татгалзлаа.')}>
                                Татгалзах
                              </button>
                            </>
                          )}
                        </article>
                      );
                    })}
                  </>
                )}
                <div className="team-finder">
                  <div className="finder-tabs" role="group" aria-label="Баг шүүх">
                    <button type="button" aria-pressed={recommended} onClick={() => setFilter('matches')}>
                      Санал болгосон <span>{ranked.length}</span>
                    </button>
                    <button type="button" aria-pressed={!recommended} onClick={() => setFilter('all')}>
                      Бүх баг <span>{teams.length}</span>
                    </button>
                  </div>
                  <label>
                    <span className="sr-only">Баг хайх</span>
                    <input type="search" placeholder="Нэр, ур чадвар, чиглэлээр хайх" value={q} onChange={(e) => setQ(e.target.value)} />
                  </label>
                  <p className="finder-meta" role="status">
                    {recommended && data.skill && <>Миний ур чадвар · <strong>{data.skill}</strong> / </>}
                    {results.length} баг олдлоо
                  </p>
                  {!results.length && (
                    <div className="notice">
                      {!teams.length ? 'Сул байртай нээлттэй баг алга.' : recommended && !ranked.length
                        ? (data.skill ? 'Таны ур чадварт тохирох баг одоогоор алга.' : 'Ур чадвар сонгоогүй тул санал болгох боломжгүй.')
                        : 'Хайлттай тохирох баг алга.'}
                      {!!teams.length && <button type="button" onClick={() => { setQ(''); setFilter('all'); }}>Бүх багийг харах</button>}
                    </div>
                  )}
                  <div className="finder-results">
                    {results.map((t) => {
                      const match = matches.find((r) => r.teamId === t.id);
                      return (
                        <article key={t.id} aria-label={t.name} data-recommended={!!match}>
                          <div className="finder-title">
                            <div>
                              <div className="eyebrow">{cat(t.category)}</div>
                              <h3>{t.name}</h3>
                            </div>
                            <Places left={t.left} max={data.max} />
                          </div>
                          {match && (
                            <div className="finder-reasons">
                              <h4>Яагаад тохирох вэ?</h4>
                              <ul>
                                {match.reasons.filter((reason) => reason !== t.left + ' сул байр').map((reason) => (
                                  <li key={reason}>{reason}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <dl>
                            <div><dt>Багт байгаа</dt><dd>{list(t.present)}</dd></div>
                            <div><dt>Хайж буй</dt><dd>{list(t.wanted)}</dd></div>
                          </dl>
                          {t.requested ? (
                            <div className="finder-pending">
                              <strong>Хүсэлт илгээсэн</strong>
                              <button type="button" onClick={() => run(() => post({ action: 'unrequest', teamId: t.id }), 'Хүсэлтийг цуцаллаа.')}>
                                Хүсэлт цуцлах
                              </button>
                            </div>
                          ) : (
                            <button type="button" className="primary" onClick={() => run(() => op({ action: 'request', teamId: t.id }), 'Хүсэлт илгээлээ.')}>
                              Нэгдэх хүсэлт <ArrowUpRight aria-hidden size={22} />
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                  <p className="text-sm">
                    Ахлагч таны хүсэлтийг зөвшөөрвөл урилга ирнэ. Та урилгыг баталгаажуулсны дараа багт нэгдэнэ.
                  </p>
                </div>
              </>
            ) : (
              <>
                <p>
                  {cat(data.mine.category)} · Гишүүд {data.mine.size}/{data.max} · Багт байгаа: {list(data.mine.present)} · Хайж буй:{' '}
                  {list(data.mine.wanted)}
                </p>
                <h3>Багийн суваг</h3>
                {channel || data.mine.channelId ? (
                  <TeamChannel channelId={(channel ?? data.mine.channelId)!} />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      run(async () => setChannel((await post<{ channelId: string }>({ action: 'channel' })).channelId), 'Суваг нээгдлээ.')
                    }
                  >
                    Багийн суваг нээх
                  </button>
                )}
                {data.mine.captain && <CaptainTools data={data} run={run} />}
              </>
            )}
          </fieldset>
        </section>
      )}
    </Frame>
  );
}

function CaptainTools({ data, run }: { data: Builder; run: ReturnType<typeof useRun>['run'] }) {
  const mine = data.mine!;
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const category = String(f.get('plannedCategory') ?? '');
    run(() =>
      post({
        action: 'profile',
        wanted: f.getAll('wanted').map(String).filter((v): v is (typeof skills)[number] => (skills as readonly string[]).includes(v)),
        category: category in categoryLabels ? (category as Category) : null,
        recruiting: f.has('recruiting'),
      }),
    );
  };
  return (
    <>
      <details>
        <summary>Багийн хайлтын тохиргоо</summary>
        <form onSubmit={save}>
          <fieldset>
            <legend>Хайж буй ур чадвар</legend>
            {skills.map((v) => (
              <label key={v}>
                <input type="checkbox" name="wanted" value={v} defaultChecked={mine.wanted.includes(v)} /> {v}
              </label>
            ))}
          </fieldset>
          <label>
            Төлөвлөж буй чиглэл
            <select name="plannedCategory" defaultValue={mine.planned ?? ''}>
              <option value="">Сонгоогүй</option>
              {Object.entries(categoryLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="recruiting" defaultChecked={mine.recruiting} /> Багаа нээлттэй жагсаалтад харуулах
          </label>
          <button type="submit">Тохиргоо хадгалах</button>
        </form>
      </details>
      {mine.invites.length > 0 && (
        <>
          <h3>Илгээсэн урилга</h3>
          <ul>
            {mine.invites.map((i) => (
              <li key={i.id}>
                {i.label} · хариу хүлээж байна{' '}
                <button type="button" onClick={() => run(() => post({ action: 'uninvite', invitationId: i.id }), 'Урилгыг буцаалаа.')}>
                  Урилга буцаах
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Баг хайж буй сурагчид</h3>
      {mine.left === 0 ? (
        <p>Баг дүүрсэн.</p>
      ) : !mine.candidates.length ? (
        <p>Одоогоор баг хайж буй сурагч алга.</p>
      ) : (
        <ul>
          {mine.candidates.map((c) => (
            <li key={c.userId}>
              <strong>
                {c.label} · {c.skill}
              </strong>
              {c.reasons.length > 0 && <span> · {c.reasons.join(' · ')}</span>}{' '}
              <button
                type="button"
                disabled={c.invited}
                onClick={() => run(() => post({ action: 'invite', userId: c.userId }), 'Урилга илгээлээ. Сурагч өөрөө баталгаажуулна.')}
              >
                {c.invited ? 'Урьсан' : 'Урилга илгээх'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ───────────── organizer ─────────────

export function OrgTeams() {
  const { data, error, reload } = useView<Org>('org');
  const { busy, message, run } = useRun(reload);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const preview = () => run(async () => setPlan(await read<Plan>('plan')), 'Урьдчилсан төлөвлөгөө бэлэн.');
  const moderate = (body: unknown) => call('/api/v2/chat/moderation', 'PUT', body);
  const suggest = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const category = String(f.get('suggestCategory') ?? '');
    run(async () => {
      if (picked.length < 2 || picked.length > (data?.limits.max ?? 4)) throw new Error('2–4 сурагч сонгоно уу.');
      await post({
        action: 'suggest',
        name: String(f.get('suggestName') ?? '').trim(),
        category: category in categoryLabels ? (category as Category) : null,
        members: picked,
      });
      setPicked([]);
    }, 'Санал илгээлээ. Бүх гишүүн зөвшөөрвөл баг бүрдэнэ.');
  };
  return (
    <Frame error={error} loading={!data} retry={reload}>
      {data && (
        <section aria-labelledby="org-team-tools" className="min-w-0">
          <h2 id="org-team-tools">Баг бүрдүүлэлт ба менторын хуваарилалт</h2>
          <Status text={message} />
          <fieldset disabled={busy} className="min-w-0">
            <h3>Менторын хамрах хүрээ</h3>
            <p>
              Баг {data.coverage.length}/{data.limits.teams} · Ментор {data.mentors.length}/{data.limits.mentors} · Ментор бүр ≤
              {data.limits.mentorTeams} баг · Менторгүй {data.coverage.filter((t) => !t.mentorId).length}
            </p>
            <button type="button" onClick={preview}>
              Автомат хуваарилалт урьдчилан харах
            </button>
            {plan && (
              <article aria-label="Автомат хуваарилалтын төлөвлөгөө">
                <p>
                  Өөрчлөлт {plan.changes} · Гараар тогтоосон {plan.pinned.length} · Түр хассан {plan.held.length} · Хамрагдаагүй{' '}
                  {plan.uncovered.length}
                </p>
                <ul>
                  {plan.pairs.map((p) => (
                    <li key={p.teamId}>
                      <strong>
                        {p.team} → {p.mentor}
                      </strong>{' '}
                      {p.kept ? '(хэвээр)' : '(шинэ)'} · {p.reasons.join(' · ')}
                    </li>
                  ))}
                </ul>
                {plan.uncovered.length > 0 && (
                  <p role="alert">Ментор хүрэлцээгүй: {plan.uncovered.map((u) => u.team).join(', ')}</p>
                )}
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const r = await post<{ changed: number }>({ action: 'apply', fingerprint: plan.fingerprint });
                      setPlan(null);
                      return r;
                    }, 'Төлөвлөгөөг хэрэгжүүллээ. Гараар хийсэн хуваарилалт хэвээр.')
                  }
                >
                  Төлөвлөгөөг хэрэгжүүлэх
                </button>
              </article>
            )}
            <ul>
              {data.coverage.map((t) => (
                <li key={t.id}>
                  <strong>{t.name}</strong> · {cat(t.category)} · {t.size} гишүүн · {t.mentor ?? 'Менторгүй'}
                  {t.manual ? ' · Гараар' : ''}
                  {t.noted ? ' · Тэмдэглэлтэй' : ''}
                  {t.hold ? ' · Автоматаас хассан' : ''}{' '}
                  {(t.manual || t.hold) && (
                    <button type="button" onClick={() => run(() => post({ action: 'release', teamId: t.id }), 'Автомат хуваарилалтад буцаалаа.')}>
                      Автомат руу буцаах
                    </button>
                  )}{' '}
                  <button
                    type="button"
                    aria-expanded={open === t.id}
                    onClick={() => setOpen(open === t.id ? null : t.id)}
                  >
                    {open === t.id ? 'Суваг хаах' : 'Багийн суваг'}
                  </button>
                  {open === t.id && <ChannelFor teamId={t.id} channelId={t.channelId} />}
                </li>
              ))}
            </ul>

            <h3>Сувгийн мэдэгдэл</h3>
            {!data.reports.length && <p>Шийдээгүй мэдэгдэл алга.</p>}
            {data.reports.map((r) => (
              <article key={r.id} aria-label={'Мэдэгдэл ' + r.team}>
                <p>
                  <strong>{r.team}</strong> · {r.author} · {r.reason}
                </p>
                <blockquote>{r.text}</blockquote>
                <button type="button" onClick={() => run(() => moderate({ channelId: r.channelId, action: 'hide', messageId: r.messageId }), 'Нуулаа.')}>
                  Зурвас нуух
                </button>{' '}
                <button type="button" onClick={() => run(() => moderate({ channelId: r.channelId, action: 'dismiss', reportId: r.id }), 'Хаалаа.')}>
                  Мэдэгдэл хаах
                </button>{' '}
                {r.authorId && (
                  <button
                    type="button"
                    onClick={() => run(() => moderate({ channelId: r.channelId, action: 'mute', userId: r.authorId, minutes: 60 }), 'Нэг цаг хаалаа.')}
                  >
                    Зохиогчийг 1 цаг хаах
                  </button>
                )}
              </article>
            ))}

            <h3>Санал болгох баг</h3>
            <p className="text-sm">
              Зөвхөн баг хайж буй (өөрөө зөвшөөрсөн) сурагчид харагдана. Эхэнд сонгосон сурагч ахлагч болно. Бүх гишүүн зөвшөөрсний дараа баг
              бүрдэнэ.
            </p>
            {!data.seekers.length ? (
              <p>Баг хайж буй сурагч алга.</p>
            ) : (
              <form onSubmit={suggest}>
                <label>
                  Багийн нэр
                  <input name="suggestName" required minLength={2} maxLength={80} />
                </label>
                <label>
                  Чиглэл
                  <select name="suggestCategory" defaultValue="">
                    <option value="">Сонгоогүй</option>
                    {Object.entries(categoryLabels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend>
                    Гишүүд · {picked.length}/{data.limits.max}
                  </legend>
                  {data.seekers.map((x) => (
                    <label key={x.userId}>
                      <input
                        type="checkbox"
                        disabled={x.suggested || (!picked.includes(x.userId) && picked.length >= data.limits.max)}
                        checked={picked.includes(x.userId)}
                        onChange={(e) =>
                          setPicked((p) => (e.target.checked ? [...p, x.userId] : p.filter((v) => v !== x.userId)))
                        }
                      />{' '}
                      {x.label} · {x.name} · {x.skill}
                      {picked[0] === x.userId ? ' · Ахлагч' : ''}
                      {x.suggested ? ' · өөр саналд' : ''}
                    </label>
                  ))}
                </fieldset>
                <button type="submit">Баг санал болгох</button>
              </form>
            )}
            {data.suggestions.map((sg) => (
              <article key={sg.id} aria-label={sg.name}>
                <h4>
                  {sg.name} · {states[sg.state]}
                  {sg.reason ? ' · ' + (reasons[sg.reason] ?? sg.reason) : ''}
                </h4>
                <p>{cat(sg.category)}</p>
                <ul>
                  {sg.members.map((m) => (
                    <li key={m.userId}>
                      {m.label} · {m.name} · {m.skill || '—'} {m.captain ? '· Ахлагч' : ''} · {answers[m.answer]}
                    </li>
                  ))}
                </ul>
                {sg.state === 'pending' && (
                  <button type="button" onClick={() => run(() => post({ action: 'withdraw', suggestionId: sg.id }), 'Саналыг буцаалаа.')}>
                    Санал буцаах
                  </button>
                )}
              </article>
            ))}
          </fieldset>
        </section>
      )}
    </Frame>
  );
}

/** Organizer: the team channel id may be created on first open; resolve it through the API, then render. */
function ChannelFor({ teamId, channelId }: { teamId: string; channelId: string | null }) {
  const [id, setId] = useState(channelId);
  const [error, setError] = useState('');
  useEffect(() => {
    if (channelId) return;
    let live = true;
    post<{ channelId: string }>({ action: 'channel', teamId }).then(
      (r) => live && setId(r.channelId),
      (e) => live && setError(e instanceof Error ? e.message : failed),
    );
    return () => {
      live = false;
    };
  }, [teamId, channelId]);
  if (error) return <p role="alert">{error}</p>;
  return id ? <TeamChannel channelId={id} moderator /> : <p role="status">Ачаалж байна…</p>;
}

// ───────────── mentor ─────────────

export function MentorTeams() {
  const { data, error, reload } = useView<MentorData>('mentor');
  const { busy, message, run } = useRun(reload);
  const [open, setOpen] = useState<Record<string, string>>({});
  const focus = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const picked = new FormData(e.currentTarget)
      .getAll('focus')
      .map(String)
      .filter((v): v is Category => v in categoryLabels);
    run(() => post({ action: 'focus', categories: picked }));
  };
  return (
    <Frame error={error} loading={!data} retry={reload}>
      {data && (
        <section aria-labelledby="mentor-channels" className="min-w-0">
          <h2 id="mentor-channels">Багийн сувгууд</h2>
          <p className="text-sm">
            Багтай зөвхөн нээлттэй, зохион байгуулагчдын хяналттай сувгаар харилцана. Хувийн чат, хувийн уулзалт, хувийн мэдээлэл цуглуулахыг
            хориглоно.
          </p>
          <Status text={message} />
          <fieldset disabled={busy} className="min-w-0">
            {data.teams.map((t) => (
              <article key={t.id} aria-label={t.name}>
                <h3>{t.name}</h3>
                <p>
                  {cat(t.category)} · {t.size} гишүүн · Багт байгаа: {list(t.present)} · Хайж буй: {list(t.wanted)}
                </p>
                {open[t.id] || t.channelId ? (
                  <TeamChannel channelId={(open[t.id] ?? t.channelId)!} />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      run(async () => {
                        const r = await post<{ channelId: string }>({ action: 'channel', teamId: t.id });
                        setOpen((o) => ({ ...o, [t.id]: r.channelId }));
                      }, '')
                    }
                  >
                    Багийн суваг нээх
                  </button>
                )}
              </article>
            ))}
            <details>
              <summary>Миний чиглэл (автомат хуваарилалтад)</summary>
              <form onSubmit={focus}>
                {Object.entries(categoryLabels).map(([k, v]) => (
                  <label key={k}>
                    <input type="checkbox" name="focus" value={k} defaultChecked={data.categories.includes(k as Category)} /> {v}
                  </label>
                ))}
                <button type="submit">Чиглэл хадгалах</button>
              </form>
            </details>
          </fieldset>
        </section>
      )}
    </Frame>
  );
}

// ───────────── supervised team channel ─────────────

type Message = { id: number; authorId: string | null; displayName: string | null; text: string; createdAt: string };
const time = (v: string) => new Date(v).toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ulaanbaatar' });

export function TeamChannel({ channelId, moderator = false }: { channelId: string; moderator?: boolean }) {
  const [items, setItems] = useState<Message[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/api/v2/chat/messages?channelId=' + encodeURIComponent(channelId);
  const load = useCallback(async () => {
    try {
      setItems((await call<{ items: Message[] }>(path)).items);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : failed);
    }
  }, [path]);
  useEffect(() => {
    let live = true;
    const tick = () =>
      call<{ items: Message[] }>(path).then(
        (r) => live && (setItems(r.items), setError('')),
        (e) => live && setError(e instanceof Error ? e.message : failed),
      );
    tick();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') tick();
    }, 15_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [path]);
  const act = async (job: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      await job();
      setStatus(done);
      await load();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : failed);
    } finally {
      setBusy(false);
    }
  };
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get('text') ?? '').trim();
    if (!text) return;
    if (/@|(?:\d[ .-]*){8}/.test(text)) return setStatus('Утас, имэйл зэрэг хувийн мэдээлэл бүү бичээрэй.');
    act(async () => {
      await call('/api/v2/chat/messages', 'POST', { channelId, text, mentions: [] });
      form.reset();
    }, 'Илгээлээ.');
  };
  return (
    <div className="notice min-w-0" role="region" aria-label="Багийн суваг">
      <p className="text-sm">
        Нээлттэй багийн суваг: гишүүд, томилогдсон ментор, зохион байгуулагчид харна. Хувийн (1:1) чат байхгүй. Утас, хаяг, нууц үг бүү
        хуваалцаарай. Зохисгүй зурвасыг «Мэдээлэх» товчоор илгээнэ үү.
      </p>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p role="status">Ачаалж байна…</p>}
      {items && !items.length && <p>Одоогоор зурвас алга.</p>}
      {items && items.length > 0 && (
        <ol aria-live="polite" className="max-h-96 overflow-y-auto">
          {items.map((m) => (
            <li key={m.id}>
              <strong>{m.displayName ?? 'Гишүүн'}</strong> <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
              <p className="break-words">{m.text}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => act(() => call('/api/v2/chat/reports', 'POST', { channelId, messageId: m.id, reason: 'other' }), 'Мэдээллээ. Зохион байгуулагч шалгана.')}
              >
                Мэдээлэх
              </button>{' '}
              {moderator && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(() => call('/api/v2/chat/moderation', 'PUT', { channelId, action: 'hide', messageId: m.id }), 'Нуулаа.')}
                >
                  Нуух
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={send}>
        <label>
          Зурвас
          <textarea name="text" required maxLength={2000} rows={2} />
        </label>
        <button type="submit" disabled={busy}>
          Илгээх
        </button>
        <span role="status" className="ml-2 empty:hidden">
          {status}
        </span>
      </form>
    </div>
  );
}
