import type { Metadata } from 'next';
import { StageDisplay } from '@/features/public-live/stage';

export const metadata: Metadata = { title: 'Тайз · HACK THE DARKHAN', robots: { index: false, follow: false } };

export default function Page() {
  return <StageDisplay />;
}
