import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { portal } from '@/lib/darkhan';
import { currentUser } from '@/server/auth/session';
import { LOGIN_HOST, portalRoutingEnabled } from '@/server/portal-hosts';
import { Claim } from '@/features/event/invite';
import '../event/event.css';
export const dynamic = 'force-dynamic';
export default async function StaffPage() {
  if (!portal) notFound();
  if (portalRoutingEnabled() && (await headers()).get('host') !== LOGIN_HOST)
    redirect('https://' + LOGIN_HOST + '/staff');
  const user = await currentUser();
  return (
    <main id="main" className="event mx-auto max-w-xl px-5 py-12">
      <Claim logged={!!user?.emailVerified} mfa={!!user?.mfa.passed} />
    </main>
  );
}
