import type { Metadata } from 'next';
import { ApplyFlow } from '@/features/apply/apply-flow';

export const metadata: Metadata = { title: 'Бүртгэлийн загвар / Application' };

export default function ApplyPage() {
  return <ApplyFlow />;
}
