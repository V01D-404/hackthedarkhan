import type { Metadata } from 'next';
import { SubmitProject } from '@/features/submit/submit-project';

export const metadata: Metadata = { title: 'Төсөл илгээх / Submit project' };

export default function SubmitPage() {
  return <SubmitProject />;
}
