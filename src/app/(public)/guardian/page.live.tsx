import type { Metadata } from 'next';
import { GuardianPage } from '@/features/public-live/guardian';

export const metadata: Metadata = { title: 'Асран хамгаалагчийн зөвшөөрөл', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function Page() {
  return <GuardianPage />;
}
