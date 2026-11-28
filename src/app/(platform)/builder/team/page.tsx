import type { Metadata } from 'next';
import { TeamBuilder } from '@/features/team/team-builder';

export const metadata: Metadata = { title: 'Баг бүрдүүлэх / Team building' };

export default function TeamPage() {
  return <TeamBuilder />;
}
