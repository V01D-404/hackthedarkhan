import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tutorialBySlug, TUTORIAL_SLUGS } from '@/features/tutorials/content';
import { TutorialPage } from '@/features/tutorials/tutorial-view';

// Static in both builds: content comes from a plain module, no database access.
export const dynamicParams = false;

export function generateStaticParams() {
  return TUTORIAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tutorial = tutorialBySlug((await params).slug);
  return tutorial ? { title: `${tutorial.title.mn} · Заавар`, description: tutorial.short.mn } : {};
}

export default async function TutorialRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!tutorialBySlug(slug)) notFound();
  return <TutorialPage slug={slug} />;
}
