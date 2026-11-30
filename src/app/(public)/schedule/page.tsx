import type { Metadata } from 'next';
import { ScheduleContent } from './content';

export const metadata: Metadata = { title: 'Хөтөлбөр' };

export default function SchedulePage() {
  return <ScheduleContent />;
}
