import { StageScreen } from '@/features/event/stage-screen';
import { notFound } from 'next/navigation';
import { publicResults } from '@/server/os-judging';
import { DARKHAN, portal, display, categoryLabels, awardLabels } from '@/lib/darkhan';
import { HttpError } from '@/server/http';
export const dynamic = 'force-dynamic';

const safe = (row: { team?: string; title: string }) =>
  display.safeParse(row.team).success && display.safeParse(row.title).success;
const category = (c: unknown) => (typeof c === 'string' && c in categoryLabels ? categoryLabels[c as keyof typeof categoryLabels] : null);

export default async function Results({ params }: { params: Promise<{ round: string }> }) {
  if (!portal) notFound();
  const data = await publicResults(DARKHAN, (await params).round).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  if (!('stage' in data) || !data.results?.length || !data.results.every(safe)) notFound();
  return (
    <StageScreen edition={data.stage === 'expo' ? 'EXPO / 01' : 'FINAL / 02'}>
      {data.stage === 'expo' ? (
        <>
          <h1 className="my-10 font-display text-5xl font-black md:text-6xl">EXPO шатны финалчид</h1>
          <p className="mb-8 max-w-2xl text-xl">Чиглэл бүрээс хамгийн ихдээ хоёр баг тайзны эцсийн шатанд оролцоно.</p>
          <ul>
            {data.results.map((row, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-6 border-t py-6 text-2xl md:text-4xl">
                <span className="text-orange">{category(row.category) ?? 'Чиглэл'}</span>
                <b>{row.team}</b>
                <span>{row.title}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <h1 className="my-10 font-display text-5xl font-black md:text-6xl">Албан ёсны дүн</h1>
          {!!data.awards?.length && (
            <section aria-labelledby="awards" className="mb-12">
              <h2 id="awards" className="sr-only">Шагнал</h2>
              <ul>
                {(data.awards ?? []).filter(safe).map((row) => (
                  <li data-award={row.award} key={row.award} className="flex flex-wrap items-baseline gap-6 border-t py-5 text-2xl md:text-4xl">
                    <strong className="text-orange">{awardLabels[row.award]}</strong>
                    <b>{row.team}</b>
                    <span>{row.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <h2 className="mb-4 font-display text-3xl font-black">Финалын эрэмбэ</h2>
          <ol>
            {data.results.map((row, i) => {
              if (!Number.isInteger(row.rank) || row.rank < 1) notFound();
              return (
                <li key={i} className="flex flex-wrap gap-6 border-t py-6 text-3xl md:text-5xl">
                  <strong className="font-display text-6xl leading-none text-orange md:text-8xl">#{row.rank}</strong>
                  <b>{row.team}</b>
                  <span>{row.title}</span>
                  {category(row.category) && <span className="text-xl opacity-80">{category(row.category)}</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </StageScreen>
  );
}
