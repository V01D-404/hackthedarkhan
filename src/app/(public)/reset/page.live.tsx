import type { Metadata } from 'next';
import { ResetForm } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Шинэ нууц үг / New password', robots: { index: false, follow: false } };

export default function Page() {
  return <ResetForm />;
}
