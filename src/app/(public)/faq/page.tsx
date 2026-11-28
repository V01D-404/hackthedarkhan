import type { Metadata } from 'next';
import { FaqContent } from './content';

export const metadata: Metadata = { title: 'Түгээмэл асуулт / FAQ' };

export default function FaqPage() {
  return <FaqContent />;
}
