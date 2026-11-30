import type { Metadata } from 'next';
import { ForgotForm } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Нууц үг сэргээх', robots: { index: false, follow: false } };

export default function Page() {
  return <ForgotForm />;
}
