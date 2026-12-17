import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { DARKHAN, portal } from '@/lib/darkhan';
import { eq } from 'drizzle-orm';
import { publicIntakeOpen } from '@/server/os-enrollment';
import { accountCreationEnabled, hosted } from '@/server/access-policy';
import { emailTransport } from '@/server/email';
import { EVENT_ID, getDb, schema } from '@/server/db/client';
import { currentUser } from '@/server/auth/session';
import { withActor } from '@/server/os-management';
import { LOGIN_HOST, PUBLIC_HOST, WWW_HOST, workspaceHost, portalRoutingEnabled } from '@/server/portal-hosts';
import { allRolesFor, hostFor, spaces, type Space } from '@/server/darkhan-access';
import { spaceForHost } from '@/server/access-spaces';
import { workspaceChoices, workspaceHref } from '@/server/darkhan-workspaces';
import { WorkspaceSelector } from '@/features/event/workspace-selector';
import { desk } from '@/server/darkhan-view';
import { CodeEntry } from '@/features/event/invite';
import { Portal } from '@/features/event/portal';
import Link from 'next/link';
import Image from 'next/image';
import { Wordmark } from '@/features/event/visuals';
import { SoundSwitch } from '@/components/motion/sound';
import './event.css';
import './festival.css';

export const dynamic = 'force-dynamic';
export default async function Event({
  searchParams,
}: {
  searchParams: Promise<{ apply?: string; role?: string; round?: string; tab?: string; notice?: string }>;
}) {
  if (!portal) notFound();
  const host = (await headers()).get('host')?.toLowerCase() ?? '';
  const routed = portalRoutingEnabled();
  const workspace = routed && workspaceHost(host);
  const query = await searchParams;
  const publicEntry = query.apply === 'builder' || query.apply === 'mentor';
  const choice = query.apply === 'mentor' ? 'mentor' : 'builder';
  if (routed && !workspace && host !== LOGIN_HOST) {
    redirect('https://' + LOGIN_HOST + '/event' + (publicEntry ? '?apply=' + choice : ''));
  }
  const legacyReference = routed ? 'https://' + WWW_HOST + '/apply/reference' : '/apply/reference';
  const next = encodeURIComponent('/event?apply=' + choice);
  const user = await currentUser();
  if (!user && workspace) redirect('/api/sso/start');
  const intakeOpen = !user || !user.emailVerified || (publicEntry && !workspace)
    ? await publicIntakeOpen(DARKHAN) : false;
  // An explicit registration visit must show the closed state before choosing a workspace.
  if (!user || !user.emailVerified || (publicEntry && !workspace && !intakeOpen)) {
    const [settings] = intakeOpen && !user
      ? await (await getDb()).select({ approved: schema.eventSettings.publicSignupApproved })
          .from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID))
      : [];
    const signup = intakeOpen && accountCreationEnabled(settings?.approved) && (!hosted() || emailTransport() !== 'none');
    return (
      <main id="main" className="event entry-shell">
        <section className="entry-print" data-choice={choice}>
          <Link href={routed ? 'https://' + PUBLIC_HOST : '/'}><Wordmark /></Link>
          <div>
            <span className="eyebrow">ДАРХАН · МОНГОЛ</span>
            <strong>{choice === 'mentor' ? 'MENTOR' : 'BUILDER'}</strong>
            <p>{choice === 'mentor' ? 'Туршлагаа хуваалц. Багийг чиглүүл.' : 'Багаа ол. Санаагаа бодит болго.'}</p>
          </div>
          <Image priority unoptimized width={320} height={460} src="/brand/mascot_transparent_derived.webp" alt="" />
        </section>
        <section className="entry-body">
        <h1>Бүртгэл</h1>
        <nav className="flex flex-wrap gap-2 font-bold">
          <a href="?apply=builder" aria-current={choice === 'builder' ? 'page' : undefined}>
            Builder · Оролцогч
          </a>
          <a href="?apply=mentor" aria-current={choice === 'mentor' ? 'page' : undefined}>
            Mentor · Ментор
          </a>
        </nav>
        {!intakeOpen && (
          <p className="notice" role="status">
            Бүртгэл одоогоор хаалттай. <a className="underline" href={'/tutorials/' + choice}>Заавар үзэх</a>
          </p>
        )}
        {intakeOpen && <p>
          {choice === 'mentor'
            ? 'Ур чадвар, зөвлөх туршлагаа танилцуулна уу. Менторын эрхийг зөвхөн баталгаажсан ажилтан авна.'
            : 'Өөрийгөө танилцуулж, багийн сонголтоо хийнэ үү.'}
        </p>}
        {user ? (
          <>
            {!user.emailVerified && <p>Имэйлээ баталгаажуулсны дараа үргэлжлүүлнэ үү.</p>}
            {user.emailVerified && <a className="btn btn-outline" href="/event">Ажлын хэсгүүд</a>}
            <a className="btn btn-primary" href="/account">
              Миний бүртгэл
            </a>
          </>
        ) : (
          <>
            <a className="btn btn-primary" href={'/login?next=' + next}>
              Нэвтрэх
            </a>{' '}
            {signup && <a className="btn btn-outline" href={'/register?next=' + next}>
              Бүртгэл үүсгэх
            </a>}
          </>
        )}
        <details>
          <summary>Ажилтны урилгатай юу?</summary>
          <p>Шүүгч, зохион байгуулагч бол урилга авсан хаягаараа нэвтэрч хоёр алхамт баталгаажуулалтаа хийнэ үү.</p>
          <CodeEntry />
        </details>
        <p><a className="underline" href={legacyReference}>Өмнөх хүсэлтийн лавлах кодтой бол</a></p>
        </section>
      </main>
    );
  }
  // Entitled spaces, computed on the server whatever host this is (the selector and the switch links);
  // the data below still comes only from this host's own space (rolesFor / desk / can).
  const { roles, choices } = await withActor(user, async (tx, a) => ({
    roles: await allRolesFor(tx, a),
    choices: await workspaceChoices(tx, a, { routed, mentorIntent: choice === 'mentor' }),
  }));
  const hostSpace = workspace ? spaceForHost(host) : null;
  const denied = routed && host === LOGIN_HOST && query.notice === 'workspace-denied';
  const role = workspace
    ? roles.find((r) => r === hostSpace)
    : denied ? undefined : (roles.find((r) => r === query.role) ?? (roles.length === 1 ? roles[0] : undefined));
  const href = (r: Space) => workspaceHref(r, routed, choice === 'mentor');
  if (!workspace && routed && role) redirect(href(role));
  if (workspace && (!role || hostFor(role) !== host)) notFound();
  if (role === 'checkin' && query.role !== 'checkin') redirect('/event?role=checkin');
  const data = role ? await withActor(user, (tx, a) => desk(tx, a, role, query.round, choice === 'mentor')) : null;
  return (
    <main id="main" className="event desk mx-auto px-4 pb-24 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-charcoal py-5">
        <a className="font-display text-2xl font-black" href={routed ? 'https://' + PUBLIC_HOST : '/'}>
          <Wordmark />
        </a>
        <SoundSwitch />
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
        <WorkspaceSelector
          denied={denied}
          choices={{ ...choices, mfaPending: choices.mfaPending || user.mfa.staffPending }}
          accountHref={routed ? 'https://' + LOGIN_HOST + '/account' : '/account'}
          applyHref={'/tutorials/' + choice}
        />
      )}
    </main>
  );
}
