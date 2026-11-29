import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Нэвтрэх', robots: { index: false, follow: false } };

export default function Page() {
  return <LoginForm />;
}
