import type { Metadata } from 'next';
import { TutorialIndex } from '@/features/tutorials/tutorial-index';

export const metadata: Metadata = {
  title: 'Заавар',
  description: 'HACK THE DARKHAN 2027 — оролцогч, ментор, зохион байгуулагч, шүүгчийн алхам алхмаар заавар. Бүртгэл одоогоор хаалттай.',
};

export default function TutorialsPage() {
  return <TutorialIndex />;
}
