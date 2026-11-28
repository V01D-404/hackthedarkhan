import type { Metadata } from 'next';
import { TracksContent } from './content';

export const metadata: Metadata = { title: 'Чиглэлүүд / Tracks' };

export default function TracksPage() {
  return <TracksContent />;
}
