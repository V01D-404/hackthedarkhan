import type { Metadata } from 'next';
import { ScheduleContent } from './content';

export const metadata: Metadata = { title: 'Хуваарь (санал) / Schedule (proposed)' };

export default function SchedulePage() {
  return <ScheduleContent />;
}
