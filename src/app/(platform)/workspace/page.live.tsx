import type { Metadata } from 'next';
import { LiveHome } from '@/features/demo/live-home';

export const metadata: Metadata = { title: 'Миний самбар' };

export default function WorkspacePage() {
  return <LiveHome />;
}
