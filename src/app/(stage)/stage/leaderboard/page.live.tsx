import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { portal } from '@/lib/darkhan';
import { stageBoard } from '@/server/darkhan-judging';
import { StageBoard } from '@/features/event/stage-board';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Шууд дүн · HACK THE DARKHAN', robots: { index: false, follow: false } };

// Venue screen. The server renders only published names and evaluation counts (see stageBoard()).
export default async function Page() {
  if (!portal) notFound();
  return <StageBoard initial={await stageBoard()} />;
}
