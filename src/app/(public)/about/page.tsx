import type { Metadata } from 'next';
import { AboutContent } from './content';

export const metadata: Metadata = { title: 'Хакатоны тухай' };

export default function AboutPage() {
  return <AboutContent />;
}
