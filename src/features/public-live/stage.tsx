'use client';

// Projected stage display: countdown, current/next schedule item, latest public announcements, and the
// category winners + Grand Prize only after organizers publish results. Public data only.
import { Crown, Trophy } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { LIVE } from '@/lib/app-mode';
import { CATEGORIES, SCHEDULE } from '@/lib/demo/config';
import { byId, categoryLeaders } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';
import { useOps } from '@/features/ops/kit';

const pad = (n: number) => String(Math.max(0, n)).padStart(2, '0');

type StageData = {
  facts: { dateConfirmed: boolean };
  stage: { countdownTo: string | null; message: string; announcements: { id: string; title: string; body: string }[] };
  schedule: { startsAt: string; titleMn: string; titleEn: string }[];
  results: { kind: string; track: string; title: string; team: string }[];
};

const demoSchedule = SCHEDULE.map(({ time, title }) => ({ startsAt: time, titleMn: title.mn, titleEn: title.en }));

export function StageDisplay() {
  return LIVE ? <LiveStage /> : <DemoStage />;
}

function LiveStage() {
  const { data } = useOps<StageData>('public', 10_000);
  return <StageScreen data={data} />;
}

function DemoStage() {
  const { state, hydrated } = useDemo();
  const { t } = useLang();
  const results = hydrated && state.resultsPublished
    ? categoryLeaders(state).flatMap(({ category, leader }) => {
      if (!leader) return [];
      const team = byId(state.teams, leader.project.teamId);
      return [{ kind: 'category', track: category.id, title: t(leader.project.title), team: team ? t(team.name) : '' }];
    })
    : [];
  return <StageScreen demo data={{
    facts: { dateConfirmed: false },
    stage: { countdownTo: null, message: 'Зохиомол өгөгдөлтэй тайзны дэлгэц', announcements: [] },
    schedule: demoSchedule,
    results,
  }} />;
}

function StageScreen({ data, demo }: { data: StageData | null; demo?: boolean }) {
  const { t, lang } = useLang();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  const target = data?.stage.countdownTo ? new Date(data.stage.countdownTo).getTime() : null;
  const left = target && now ? Math.max(0, Math.floor((target - now) / 1000)) : null;
  const ub = now ? new Date(now + 8 * 3600_000).toISOString().slice(11, 16) : '';
  const schedule = data?.schedule ?? [];
  const current = [...schedule].reverse().find((x) => x.startsAt <= ub);
  const next = schedule.find((x) => x.startsAt > ub);
  const title = (x: StageData['schedule'][number]) => (lang === 'mn' ? x.titleMn : x.titleEn);
  const results = data?.results ?? [];

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr_auto] gap-8 p-6 md:p-12">
      <header className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <Image src="/brand/mark_transparent_derived.webp" alt="" width={72} height={72} className="size-14 md:size-18" />
          <p className="font-display text-2xl leading-none font-black uppercase md:text-4xl">Hack the<br />Darkhan <span className="text-orange">27</span></p>
        </div>
        <p className="font-mono text-3xl font-bold tabular-nums md:text-5xl" aria-label={t('Одоогийн цаг', 'Current time')}>{ub}</p>
      </header>

      {results.length ? (
        <section aria-label={t('Үр дүн', 'Results')} className="grid content-center gap-6">
          <p className="eyebrow text-orange">{t('Үр дүн', 'Results')}</p>
          {results.filter((r) => r.kind === 'grand').map((r) => (
            <div key="grand" className="rounded-lg border-4 border-orange p-6 md:p-10">
              <p className="flex items-center gap-3 font-mono text-xl font-bold tracking-[0.2em] text-orange uppercase"><Crown className="size-8" aria-hidden /> Grand Prize</p>
              <p className="font-display mt-3 text-6xl leading-none font-black uppercase md:text-8xl">{r.title}</p>
              <p className="mt-2 text-2xl text-paper/70">{r.team}</p>
            </div>
          ))}
          <div className="grid gap-4 md:grid-cols-3">
            {results.filter((r) => r.kind === 'category').map((r) => (
              <div key={r.track} className="rounded-lg border-2 border-paper/30 p-5">
                <p className="flex items-center gap-2 font-mono text-sm font-bold tracking-[0.15em] text-orange uppercase"><Trophy className="size-5" aria-hidden />{t(CATEGORIES.find((c) => c.id === r.track)?.mn ?? r.track, CATEGORIES.find((c) => c.id === r.track)?.name ?? r.track)}</p>
                <p className="font-display mt-2 text-4xl leading-none font-black uppercase">{r.title}</p>
                <p className="mt-1 text-lg text-paper/70">{r.team}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="grid content-center gap-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            {left !== null ? (
              <>
                <p className="eyebrow text-orange">{t('Хугацаа дуусахад', 'Time remaining')}</p>
                <p className="font-display mt-2 text-[22vw] leading-[0.85] font-black tabular-nums lg:text-[13vw]" aria-live="off">{pad(Math.floor(left / 3600))}:{pad(Math.floor((left % 3600) / 60))}<span className="text-orange">:{pad(left % 60)}</span></p>
              </>
            ) : (
              <p className="font-display text-7xl leading-none font-black uppercase md:text-9xl">{t('Бүтээцгээе.', 'Let’s build.')}</p>
            )}
            {data?.stage.message && <p className="mt-6 max-w-4xl text-3xl leading-snug font-semibold md:text-4xl">{data.stage.message}</p>}
          </div>
          <div className="space-y-6">
            {(current || next) && (
              <div className="rounded-lg border-2 border-paper/25 p-5">
                {current && <p className="text-2xl"><span className="font-mono text-orange">{current.startsAt}</span> · <span className="font-bold">{title(current)}</span></p>}
                {next && <p className="mt-2 text-lg text-paper/70">{t('Дараа нь', 'Next')}: <span className="font-mono">{next.startsAt}</span> · {title(next)}</p>}
              </div>
            )}
            <ul className="space-y-3" aria-label={t('Мэдэгдэл', 'Announcements')}>
              {(data?.stage.announcements ?? []).slice(0, 3).map((a) => (
                <li key={a.id} className="border-l-4 border-orange pl-4">
                  <p className="text-2xl font-bold">{a.title}</p>
                  <p className="text-lg text-paper/75">{a.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <footer className="flex items-end justify-between gap-6">
        <p className="text-sm text-paper/60">{demo ? t('Туршилтын тайз · Хуваарь, үр дүн зохиомол', 'Demo stage · Fictional schedule and results') : data && !data.facts.dateConfirmed ? t('Огноо, байршил баталгаажаагүй (дотоод туршилт)', 'Date and venue not confirmed (internal testing)') : ''}</p>
        <Image src="/brand/mascot_transparent_derived.webp" alt="" width={160} height={160} className="hidden w-32 md:block" />
      </footer>
    </div>
  );
}
