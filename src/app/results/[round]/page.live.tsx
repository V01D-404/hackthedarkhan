import { notFound } from 'next/navigation';
import { publicResults } from '@/server/os-judging';
import { DARKHAN, portal, display } from '@/lib/darkhan';
import { HttpError } from '@/server/http';
export const dynamic = 'force-dynamic';
export default async function Results({ params }: { params: Promise<{ round: string }> }) {
  if (!portal) notFound();
  const { results } = await publicResults(DARKHAN, (await params).round).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  if (!results?.length) notFound();
  return (
    <main id="main" className="min-h-screen bg-charcoal p-6 text-paper md:p-16">
      <p className="eyebrow">HACK THE DARKHAN 2027</p>
      <h1 className="my-10 font-display text-6xl font-black">Албан ёсны дүн</h1>
      <ol>
        {results.map((row, i) => {
          if (
            !Number.isInteger(row.rank) ||
            row.rank < 1 ||
            !display.safeParse(row.team).success ||
            !display.safeParse(row.title).success
          )
            notFound();
          return (
            <li key={i} className="flex flex-wrap gap-6 border-t py-6 text-3xl md:text-5xl">
              <strong className="font-display text-6xl leading-none text-orange md:text-8xl">#{row.rank}</strong>
              <b>{row.team}</b>
              <span>{row.title}</span>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
