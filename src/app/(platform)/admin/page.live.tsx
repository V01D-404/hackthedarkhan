import type { Metadata } from 'next';
import { redirect, notFound } from 'next/navigation';
import { currentUser } from '@/server/auth/session';
import { ControlCenter } from '@/features/organizer/control/control-center';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Системийн удирдлага', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const user = await currentUser();
  if (!user) redirect('/login?next=/admin');
  if (user.mfa.staffPending) redirect('/account#security');
  if (!user.roles.includes('admin')) notFound();
  return <ControlCenter adminOnly />;
}
