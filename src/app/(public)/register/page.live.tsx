import type { Metadata } from 'next';
import { RegisterForm } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Бүртгэл / Sign up', robots: { index: false, follow: false } };

export default function Page() {
  return <RegisterForm />;
}
