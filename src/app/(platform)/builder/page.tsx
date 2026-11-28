import type { Metadata } from 'next';
import { BuilderDashboard } from '@/features/builder/builder-dashboard';

export const metadata: Metadata = { title: 'Builder самбар / Builder dashboard' };

export default function BuilderPage() {
  return <BuilderDashboard />;
}
