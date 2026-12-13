import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { portal } from '@/lib/darkhan';
import { currentUser } from '@/server/auth/session';
import { withActor } from '@/server/os-management';
import { LOGIN_HOST, PUBLIC_HOST, WWW_HOST, workspaceHost, portalRoutingEnabled } from '@/server/portal-hosts';
import { rolesFor, hostFor, spaces, type Space } from '@/server/darkhan-access';
import { desk } from '@/server/darkhan-view';
import { CodeEntry } from '@/features/event/invite';
import { Portal } from '@/features/event/portal';
import './event.css';

export const dynamic = 'force-dynamic';
export default async function Event({
  searchParams,
}: {
  searchParams: Promise<{ apply?: string; role?: string; round?: string; tab?: string }>;
}) {
  if (!portal) notFound();
  const host = (await headers()).get('host')?.toLowerCase() ?? '';
  const routed = portalRoutingEnabled();
  const workspace = routed && workspaceHost(host);
  const query = await searchParams;
  if (routed && !workspace && host !== LOGIN_HOST) {
    redirect('https://' + LOGIN_HOST + '/event' + (query.apply === 'mentor' ? '?apply=mentor' : ''));
  }
  const legacyReference = routed ? 'https://' + WWW_HOST + '/apply/reference' : '/apply/reference';
  const choice = query.apply === 'mentor' ? 'mentor' : 'builder';
  const next = encodeURIComponent('/event?apply=' + choice);
  const user = await currentUser();
  if (!user && workspace) redirect('/api/sso/start');
  if (!user || !user.emailVerified)
    return (
      <main id="main" className="event mx-auto max-w-xl px-5 py-20">
        <p className="eyebrow">HACK THE DARKHAN 2027</p>
        <h1>Бүртгэл</h1>
        <nav className="flex flex-wrap gap-2 font-bold">
          <a href="?apply=builder" aria-current={choice === 'builder' ? 'page' : undefined}>
            Builder · Оролцогч
          </a>
          <a href="?apply=mentor" aria-current={choice === 'mentor' ? 'page' : undefined}>
            Mentor · Ментор
          </a>
        </nav>
        <p>
          {choice === 'mentor'
            ? 'Ур чадвар, зөвлөх туршлагаа танилцуулна уу. Менторын эрхийг зөвхөн баталгаажсан ажилтан авна.'
            : 'Өөрийгөө танилцуулж, багийн сонголтоо хийнэ үү.'}
        </p>
        <p>Шүүгч, зохион байгуулагч бол урилга авсан хаягаараа нэвтэрч хоёр алхамт баталгаажуулалтаа хийнэ үү.</p>
        <CodeEntry />
        <p><a className="underline" href={legacyReference}>Өмнөх хүсэлтийн лавлах кодтой бол</a></p>
        {user ? (
          <>
            <p>Имэйлээ баталгаажуулсны дараа үргэлжлүүлнэ үү.</p>
            <a className="btn btn-primary" href="/account">
              Миний бүртгэл
            </a>
          </>
        ) : (
          <>
            <a className="btn btn-primary" href={'/login?next=' + next}>
              Нэвтрэх
            </a>{' '}
            <a className="btn btn-outline" href={'/register?next=' + next}>
              Бүртгэл үүсгэх
            </a>
          </>
        )}
      </main>
    );
  const roles = await withActor(user, rolesFor);

  const role =
    roles.find((r) => (workspace ? hostFor(r) === host : r === query.role)) ??
    (roles.length === 1 ? roles[0] : undefined);
  const href = (r: Space) =>
    routed
      ? 'https://' + hostFor(r) + '/api/sso/start' + (r === 'app' && choice === 'mentor' ? '?apply=mentor' : '')
      : '/event?role=' + r;
  if (!workspace && routed && role) redirect(href(role));
  if (workspace && (!role || hostFor(role) !== host)) notFound();
  if (role === 'checkin' && query.role !== 'checkin') redirect('/event?role=checkin');
  const data = role ? await withActor(user, (tx, a) => desk(tx, a, role, query.round, choice === 'mentor')) : null;
  return (
    <main id="main" className="event mx-auto max-w-6xl px-4 pb-24 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-charcoal py-5">
        <a className="font-display text-2xl font-black" href={routed ? 'https://' + PUBLIC_HOST : '/'}>
          HACK THE DARKHAN <span className="text-orange">2027</span>
        </a>
        <nav className="flex flex-wrap gap-3 text-sm font-bold">
          {roles.length > 1 &&
            roles.map((r) => (
              <a key={r} aria-current={r === role ? 'page' : undefined} href={href(r)}>
                {spaces[r]}
              </a>
            ))}
          <a href={routed ? 'https://' + LOGIN_HOST + '/account' : '/account'}>Хувийн тохиргоо</a>
          <a href={legacyReference}>Өмнөх хүсэлтийн лавлах код</a>
        </nav>
      </header>
      {data && role ? (
        <Portal data={data} title={spaces[role]} tab={query.tab} />
      ) : (
        <h1>
          {roles.length ? 'Ажлын хэсгээ сонгоно уу' : 'Хувийн тохиргоонд хоёр алхамт баталгаажуулалтаа идэвхжүүлнэ үү.'}
        </h1>
      )}
    </main>
  );
}
