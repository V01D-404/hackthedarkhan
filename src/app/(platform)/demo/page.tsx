import type { Metadata } from 'next';
import { DemoHub } from '@/features/demo/demo-hub';
import { LiveHome } from '@/features/demo/live-home';
import { LIVE } from '@/lib/app-mode';

export const metadata: Metadata = { title: LIVE ? 'Нүүр / Home' : 'Demo төв / Demo hub' };

export default function DemoPage() {
  return LIVE ? <LiveHome /> : <DemoHub />;
}
