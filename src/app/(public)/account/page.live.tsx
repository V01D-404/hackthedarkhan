import type { Metadata } from 'next';
import { AccountPanel } from '@/features/auth/auth-forms';

export const metadata: Metadata = { title: 'Бүртгэл / Account', robots: { index: false, follow: false } };

export default function Page() {
  return <AccountPanel />;
}
