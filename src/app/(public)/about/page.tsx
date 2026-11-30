import type { Metadata } from 'next';
import { AboutContent } from './content';

export const metadata: Metadata = { title: 'Тухай ба төслийн санал' };

export default function AboutPage() {
  return <AboutContent />;
}
