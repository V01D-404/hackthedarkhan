import type { Metadata } from 'next';
import { JudgePanel } from '@/features/judge/judge-panel';

export const metadata: Metadata = { title: 'Шүүгч / Judge' };

export default function JudgePage() {
  return <JudgePanel />;
}
