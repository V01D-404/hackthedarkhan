import type { Metadata } from 'next';
import { VerifyView } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Имэйл баталгаажуулах / Verify email', robots: { index: false, follow: false } };

export default function Page() {
  return <VerifyView />;
}
