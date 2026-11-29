import type { Metadata } from 'next';
import { TracksContent } from './content';

export const metadata: Metadata = { title: 'Чиглэлүүд' };

export default function TracksPage() {
  return <TracksContent />;
}
