'use client';
// Full-screen live leaderboard for the venue screen (/stage/leaderboard). Published information only: EXPO finalists
// after the EXPO round is published, then the final ranking and awards. Before that: evaluation progress, no scores.
// Polls every 15 s while visible; no decorative motion (the progress bar only transitions when motion is allowed).
import { useEffect, useState } from 'react';
import './stage.css';
import { awardLabels, categoryLabels } from '@/lib/darkhan';
import { projectCategories } from '@/lib/os-contract';
import type { StageBoard as Board } from '@/server/darkhan-judging';

const POLL = 15_000;
const clock = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString().slice(11, 16); // Ulaanbaatar
const name = (v: string | null) => v ?? '—';
const category = (c: string | null) => (c && c in categoryLabels ? categoryLabels[c as keyof typeof categoryLabels] : '');

export function StageBoard({ initial }: { initial: Board }) {
  const [data, setData] = useState(initial);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let live = true;
    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      fetch('/api/v2/darkhan/judging?view=stage', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((body: { item: Board }) => {
          if (!live) return;
          setData(body.item);
          setStale(false);
        })
        .catch(() => live && setStale(true));
    };
    const timer = setInterval(tick, POLL);
    document.addEventListener('visibilitychange', tick);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const heading = {
    waiting: 'Шүүлт удахгүй эхэлнэ',
    judging: 'Шүүлт явагдаж байна',
    finalists: 'Финалд шалгарсан багууд',
    final: 'Албан ёсны дүн',
  }[data.phase];
  return (
    <div data-phase={data.phase} className="venue-board grid min-h-dvh grid-rows-[auto_1fr_auto] gap-[3vh] px-[4vw] py-[4vh]">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[clamp(1rem,1.4vw,1.75rem)] font-bold tracking-[0.2em] text-orange uppercase">HACK THE DARKHAN 2027</p>
          <h1 className="font-display text-[clamp(2.75rem,5.5vw,7rem)] leading-none font-black">{heading}</h1>
        </div>
        <p className="font-mono text-[clamp(1rem,1.3vw,1.6rem)] tabular-nums opacity-80">Шинэчилсэн {clock(data.updatedAt)}</p>
      </header>

      <section aria-live="polite" className="grid content-center">
        {data.phase === 'waiting' && <p className="text-[clamp(1.75rem,3vw,3.5rem)] font-semibold">Дүн баталгаажиж нийтлэгдсэний дараа энд гарна.</p>}
        {data.phase === 'judging' && data.progress && <Progress p={data.progress} big />}
        {data.phase === 'finalists' && (
          <div className="grid gap-[3vw] lg:grid-cols-3">
            {projectCategories.map((c) => (
              <div key={c} className="border-t-4 border-orange pt-[2vh]">
                <h2 className="font-mono text-[clamp(1.1rem,1.6vw,2rem)] font-bold tracking-[0.12em] text-orange uppercase">{category(c)}</h2>
                <ul className="mt-[2vh] grid gap-[3vh]">
                  {data.finalists.filter((f) => f.category === c).map((f, i) => (
                    <li key={i}>
                      <p className="font-display text-[clamp(2.25rem,3.6vw,5rem)] leading-[1.02] font-black">{name(f.team)}</p>
                      <p className="mt-1 text-[clamp(1.25rem,1.8vw,2.4rem)] opacity-85">{name(f.title)}</p>
                    </li>
                  ))}
                  {!data.finalists.some((f) => f.category === c) && <li className="text-[clamp(1.25rem,1.8vw,2.4rem)] opacity-70">Финалчин алга</li>}
                </ul>
              </div>
            ))}
          </div>
        )}
        {data.phase === 'final' && (
          <div className="grid gap-[4vh]">
            <ul className="grid gap-[2vw] lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
              {data.awards.map((a) => (
                <li key={a.award} data-award={a.award} className={a.award === 'grand' ? 'rounded-lg border-4 border-orange p-[2vw]' : 'rounded-lg border-2 border-paper/40 p-[1.5vw]'}>
                  <p className="font-mono text-[clamp(1rem,1.3vw,1.75rem)] font-bold tracking-[0.12em] text-orange uppercase">{awardLabels[a.award]}</p>
                  <p className={'mt-2 font-display leading-[1.02] font-black ' + (a.award === 'grand' ? 'text-[clamp(2.5rem,4.2vw,6rem)]' : 'text-[clamp(1.75rem,2.5vw,3.5rem)]')}>{name(a.team)}</p>
                  <p className="mt-1 text-[clamp(1.1rem,1.5vw,2rem)] opacity-85">{name(a.title)}</p>
                </li>
              ))}
            </ul>
            <ol className="grid gap-x-[4vw] gap-y-[1.5vh] lg:grid-cols-2" aria-label="Финалын эрэмбэ">
              {data.ranking.map((r, i) => (
                <li key={i} className="flex items-baseline gap-[1.5vw] border-t border-paper/30 pt-[1vh]">
                  <span className="font-display text-[clamp(2rem,3vw,4rem)] leading-none font-black text-orange tabular-nums">#{r.rank}</span>
                  <span className="min-w-0">
                    <span className="block text-[clamp(1.5rem,2.2vw,3rem)] leading-tight font-bold">{name(r.team)}</span>
                    <span className="block text-[clamp(1rem,1.4vw,1.9rem)] opacity-80">{name(r.title)} · {category(r.category)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <footer className="flex flex-wrap items-end justify-between gap-4 text-[clamp(1rem,1.2vw,1.5rem)]">
        {data.phase === 'finalists' && data.progress ? <Progress p={data.progress} /> : <span />}
        <p className="opacity-75">
          {stale ? 'Холболт түр тасарсан · сүүлийн нийтлэгдсэн мэдээлэл' : 'Зөвхөн баталгаажсан, нийтлэгдсэн мэдээлэл'} · Үзэгчдийн санал албан ёсны оноонд нөлөөлөхгүй
        </p>
      </footer>
    </div>
  );
}

function Progress({ p, big = false }: { p: NonNullable<Board['progress']>; big?: boolean }) {
  const pct = p.assigned ? Math.round((p.completed / p.assigned) * 100) : 0;
  return (
    <div className={big ? 'grid max-w-[70vw] gap-[2vh]' : 'grid min-w-[30vw] gap-2'}>
      <p className={big ? 'font-display text-[clamp(4rem,9vw,12rem)] leading-none font-black tabular-nums' : 'font-bold'}>
        {big ? <>{p.completed}<span className="text-orange"> / {p.assigned}</span></> : (p.stage === 'final' ? 'Финалын шүүлт' : 'EXPO шүүлт') + ' · ' + p.completed + ' / ' + p.assigned + ' үнэлгээ'}
      </p>
      {big && (
        <p className="text-[clamp(1.5rem,2.4vw,3rem)] font-semibold">
          үнэлгээ баталгаажсан · {p.projects} төсөл · {p.stage === 'final' ? 'Финал' : 'EXPO'} шат
        </p>
      )}
      <div className="h-[1.5vh] min-h-3 overflow-hidden rounded-full bg-paper/20" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Үнэлгээний явц">
        <div className="h-full bg-orange motion-safe:transition-[width] motion-safe:duration-700" style={{ width: pct + '%' }} />
      </div>
    </div>
  );
}
