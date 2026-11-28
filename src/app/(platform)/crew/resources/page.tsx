import type { Metadata } from 'next';
import { ResourcesDesk } from '@/features/resources/resources-desk';

export const metadata: Metadata = { title: 'Нөөц ба олголт / Resources' };

export default function ResourcesPage() {
  return <ResourcesDesk />;
}
