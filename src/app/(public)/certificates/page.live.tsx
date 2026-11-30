import type { Metadata } from 'next';
import { CertificateVerify } from '@/features/public-live/certificate';

export const metadata: Metadata = { title: 'Гэрчилгээ шалгах', robots: { index: false, follow: false } };

export default function Page() {
  return <CertificateVerify />;
}
