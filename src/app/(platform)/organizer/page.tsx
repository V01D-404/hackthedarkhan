import type { Metadata } from 'next';
import { OrganizerDashboard } from '@/features/organizer/organizer-dashboard';

export const metadata: Metadata = { title: 'Зохион байгуулагч' };

export default function OrganizerPage() {
  return <OrganizerDashboard />;
}
