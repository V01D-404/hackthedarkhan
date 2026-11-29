import type { Metadata } from 'next';
import { ControlCenter } from '@/features/organizer/control/control-center';

export const metadata: Metadata = { title: 'Удирдлагын төв' };

export default function Page() {
  return <ControlCenter />;
}
