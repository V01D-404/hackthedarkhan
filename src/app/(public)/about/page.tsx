import type { Metadata } from 'next';
import { AboutContent } from './content';

export const metadata: Metadata = { title: 'Тухай ба төслийн санал / About & proposal' };

export default function AboutPage() {
  return <AboutContent />;
}
