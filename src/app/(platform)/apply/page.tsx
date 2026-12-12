import {redirect} from 'next/navigation';
import {portal} from '@/lib/darkhan';
import {LIVE} from '@/lib/app-mode';
import type { Metadata } from 'next';
import { ApplyFlow } from '@/features/apply/apply-flow';

export const metadata: Metadata = { title: 'Хакатоны бүртгэл' };

export default function ApplyPage() {
  if(LIVE&&portal)redirect('/event');
  return <ApplyFlow />;
}
