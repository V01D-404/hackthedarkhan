import type { Metadata } from 'next';
import { CheckInDesk } from '@/features/checkin/checkin-desk';

export const metadata: Metadata = { title: 'QR check-in' };

export default function CheckInPage() {
  return <CheckInDesk />;
}
