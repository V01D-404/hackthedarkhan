'use client';

import { ChevronRight, ClipboardCheck, Gavel, Home, KeyRound, LifeBuoy, LayoutDashboard, LayoutGrid, LogOut, MessagesSquare, Monitor, Package, QrCode, RotateCcw, Send, ShieldAlert, Sparkles, UserPlus, UserRound, Users, WifiOff } from 'lucide-react';
import { PortalLink as Link, navigatePortal, usePortalHost } from '@/components/layout/portal-link';
import { portalForHost, portalForPath, PORTALS_ENABLED } from '@/lib/portals';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { BrandMark } from '@/components/brand/brand';
import { PageEnter } from '@/components/motion/reveal';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cx } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { lifecycleLabel, signOut } from '@/features/auth/auth-forms';
import { LIVE } from '@/lib/app-mode';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';
import { TourBar, TourSpacer } from './tour-bar';

export interface Workspace {
  id: 'hub' | 'applicant' | 'builder' | 'crew' | 'judge' | 'organizer' | 'admin';
  label: L;
  home: string;
  /** Live mode: roles that may open this workspace ('any' = every signed-in user). */
  roles: string[] | 'any';
  links: { href: string; label: L; icon: typeof Home }[];
}

export const WORKSPACES: Workspace[] = [
  { id: 'hub', label: LIVE ? l('Нүүр', 'Home') : l('Demo төв', 'Demo hub'), home: LIVE ? '/workspace' : '/demo', roles: 'any', links: [{ href: LIVE ? '/workspace' : '/demo', label: LIVE ? l('Миний самбар', 'My overview') : l('Аялал ба дүрүүд', 'Tour and roles'), icon: LayoutGrid }] },
  { id: 'applicant', label: l('Бүртгэл', 'Enrollment'), home: '/apply', roles: 'any', links: [{ href: '/apply', label: LIVE ? l('Хакатоны бүртгэл', 'Enrollment') : l('Бүртгэлийн загвар', 'Application mock-up'), icon: UserPlus }] },
  {
    id: 'builder',
    label: l('Бүтээгч', 'Builder'),
    home: '/builder',
    roles: 'any',
    links: [
      { href: '/builder', label: l('Самбар', 'Dashboard'), icon: Home },
      { href: '/builder/team', label: l('Баг', 'Team'), icon: Users },
      { href: '/builder/submit', label: l('Төсөл илгээх', 'Submit project'), icon: Send },
      ...(LIVE ? [{ href: '/builder/help', label: l('Тусламж', 'Help'), icon: LifeBuoy }, { href: '/builder/community', label: l('Асуулт, хариулт', 'Community Q&A'), icon: MessagesSquare }] : []),
    ],
  },
  {
    id: 'crew',
    label: l('Үйл ажиллагаа', 'Crew'),
    home: '/crew/check-in',
    roles: ['crew', 'organizer', 'admin'],
    links: [
      { href: '/crew/check-in', label: l('QR check-in', 'QR check-in'), icon: QrCode },
      { href: '/crew/resources', label: l('Нөөц, хоол, бэлэг', 'Equipment, meals, merch'), icon: Package },
      ...(LIVE ? [{ href: '/crew/help', label: l('Тусламжийн хүсэлт', 'Help requests'), icon: LifeBuoy }, { href: '/crew/ops', label: l('Миний үүрэг', 'My duties'), icon: ShieldAlert }] : []),
    ],
  },
  { id: 'judge', label: l('Шүүгч', 'Judge'), home: '/judge', roles: ['judge'], links: [{ href: '/judge', label: l('Үнэлгээний дараалал', 'Review queue'), icon: Gavel }] },
  {
    id: 'organizer',
    label: l('Зохион байгуулагч', 'Organizer'),
    home: '/organizer',
    roles: ['organizer', 'admin'],
    links: [
      { href: '/organizer', label: l('Хяналтын самбар', 'Control dashboard'), icon: LayoutDashboard },
      ...(LIVE ? [{ href: '/organizer/control', label: l('Удирдлагын төв', 'Control center'), icon: Sparkles }, { href: '/stage', label: l('Тайзны дэлгэц', 'Stage display'), icon: Monitor }] : []),
    ],
  },
  ...(LIVE ? [{ id: 'admin' as const, label: l('Администратор', 'Administration'), home: '/admin', roles: ['admin'], links: [{ href: '/admin', label: l('Эрх ба тохиргоо', 'Access & settings'), icon: ShieldAlert }] }] : []),
];

export const workspaceFor = (path: string) =>
  WORKSPACES.find((w) => w.id !== 'hub' && w.links.some((x) => x.href === path || (x.href !== '/builder' && path.startsWith(x.href)))) ?? (path.startsWith('/builder') ? WORKSPACES[2] : WORKSPACES[0]);

const allowed = (w: Workspace, roles: string[] | undefined) => !LIVE || w.roles === 'any' || (!!roles && w.roles.some((r) => roles.includes(r)));

function RoleSwitcher({ current }: { current: Workspace }) {
  const router = useRouter();
  const { t } = useLang();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="role-switch" className="sr-only">
        {t('Дүр солих (симуляц — нэвтрэлт биш)', 'Switch role (simulation — not a login)')}
      </label>
      <span aria-hidden className="hidden font-mono text-[11px] font-semibold tracking-[0.06em] text-muted uppercase xl:inline">
        {t('Дүр', 'Role')}
      </span>
      <select id="role-switch" value={current.id} onChange={(e) => router.push(WORKSPACES.find((w) => w.id === e.target.value)!.home)} className="input min-h-11 w-auto py-2 pr-8 text-sm font-semibold">
        {WORKSPACES.map((w) => (
          <option key={w.id} value={w.id}>
            {t(w.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

function UserMenu() {
  const { user, refresh } = useDemo();
  const { t } = useLang();
  const router = useRouter();
  if (!user) return null;
  return (
    <div className="flex items-center gap-1">
      <Link href="/account" className="btn btn-sm btn-ghost max-w-44" title={user.email}>
        <UserRound className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{user.displayName}</span>
      </Link>
      <button
        type="button"
        className="btn btn-sm btn-ghost px-2.5"
        aria-label={t('Гарах', 'Sign out')}
        onClick={async () => {
          await signOut();
          await refresh();
          navigatePortal(router, '/login');
        }}
      >
        <LogOut className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function DemoResetButton({ className, variant = 'strip' }: { className?: string; variant?: 'strip' | 'button' }) {
  const { reset } = useDemo();
  const { notify } = useToast();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  if (LIVE) return null; // real data is never "reset" from the UI
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cx(variant === 'strip' ? 'inline-flex min-h-8 items-center gap-1.5 rounded-xs px-2 font-semibold text-on-dark hover:bg-charcoal-3' : 'btn btn-danger', className)}
      >
        <RotateCcw className="size-3.5" aria-hidden /> {t('Demo сэргээх', 'Reset demo')}
      </button>
      <ConfirmDialog
        open={open}
        title={t('Demo-г анхны төлөвт сэргээх үү?', 'Reset the demo to its starting state?')}
        confirmLabel={t('Тийм, сэргээх', 'Yes, reset')}
        onClose={() => setOpen(false)}
        onConfirm={() => {
          reset();
          notify(l('Demo анхны зохиомол өгөгдөл рүү буцлаа.', 'The demo is back to its starting fictional data.'), 'success');
        }}
      >
        <p>{t('Энэ браузерт хадгалсан бүх demo үйлдэл (өргөдөл, баг, check-in, илгээлт, оноо) устаж, ижил анхны seed өгөгдөл сэргээгдэнэ.', 'Every demo action saved in this browser (application, team, check-ins, submissions, scores) is cleared and the same starting seed data is restored.')}</p>
        <p className="text-sm text-muted">{t('Бодит хэрэглэгч, сервер, өгөгдлийн сан огт байхгүй тул өөр хэнд ч нөлөөлөхгүй.', 'There are no real users, servers or databases, so this affects nobody else.')}</p>
      </ConfirmDialog>
    </>
  );
}

/** Live mode: nothing inside the platform renders until the server has confirmed who is asking. */
function LiveGate({ ws, children }: { ws: Workspace; children: ReactNode }) {
  const { hydrated, user, offline, refresh } = useDemo();
  const { t } = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const needLogin = hydrated && !user && !offline;
  useEffect(() => {
    if (needLogin) navigatePortal(router, `/login?next=${encodeURIComponent(pathname)}`);
  }, [needLogin, router, pathname]);

  if (!hydrated || needLogin)
    return (
      <div aria-busy="true" aria-label={t('Ачаалж байна', 'Loading')} className="space-y-3 py-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-16 rounded-md" style={{ opacity: 1 - i * 0.2 }} />
        ))}
      </div>
    );
  if (offline && !user)
    return (
      <div role="alert" className="anim-rise mx-auto max-w-md rounded-lg border-2 border-danger bg-paper p-6 text-center">
        <WifiOff className="mx-auto size-8 text-danger" aria-hidden />
        <p className="mt-3 text-lg font-bold">{t('Сервертэй холбогдож чадсангүй', 'Could not reach the server')}</p>
        <p className="mt-1 text-sm text-muted">{t('Бодит өгөгдлийг харуулах боломжгүй байна. Зохиомол өгөгдөл харуулахгүй.', 'Real data cannot be shown right now. No placeholder data is displayed.')}</p>
        <button type="button" className="btn btn-dark mt-4" onClick={() => void refresh()}>
          {t('Дахин оролдох', 'Try again')}
        </button>
      </div>
    );
  if (!allowed(ws, user?.roles) && user?.mfa?.staffPending)
    return (
      <div role="alert" className="anim-rise mx-auto max-w-md rounded-lg border-2 border-charcoal bg-paper p-6 text-center">
        <KeyRound className="mx-auto size-8 text-cobalt" aria-hidden />
        <p className="mt-3 text-lg font-bold">{t('Хоёр алхамт баталгаажуулалт шаардлагатай', 'Two-step verification required')}</p>
        <p className="mt-1 text-sm text-muted">{t('Ажилтны эрх нээгдэхийн тулд баталгаажуулах аппын кодоо оруулна уу.', 'Enter the code from your authenticator app to unlock staff access.')}</p>
        <Link href="/account#security" className="btn btn-primary mt-4">{t('Код оруулах', 'Enter code')}</Link>
      </div>
    );
  if (!allowed(ws, user?.roles))
    return (
      <div role="alert" className="anim-rise mx-auto max-w-md rounded-lg border-2 border-charcoal bg-paper p-6 text-center">
        <ShieldAlert className="mx-auto size-8 text-orange-ink" aria-hidden />
        <p className="mt-3 text-lg font-bold">{t('Энэ хэсэгт нэвтрэх эрхгүй', 'You do not have access to this area')}</p>
        <p className="mt-1 text-sm text-muted">{t('Эрхийг зөвхөн зохион байгуулагч, администратор олгоно.', 'Access is granted only by an organizer or administrator.')}</p>
        <Link href="/workspace" className="btn btn-dark mt-4">
          {t('Нүүр рүү', 'Back to home')}
        </Link>
      </div>
    );
  return <>{children}</>;
}

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ws = workspaceFor(pathname);
  const { recoveredFromCorruption, user, extra, offline } = useDemo();
  const { t } = useLang();
  const host = usePortalHost();
  const portal = LIVE && PORTALS_ENABLED ? portalForHost(host) : undefined;
  const permitted = WORKSPACES.filter((w) => allowed(w, user?.roles));
  const visible = portal ? permitted.filter((w) => portalForPath(w.home) === portal) : permitted;
  const other = portal && user ? permitted.filter((w) => portalForPath(w.home) !== portal && w.id !== 'applicant' && w.id !== 'builder') : [];

  return (
    <div className="min-h-dvh portal-shell" data-portal={portal}>
      {/* Persistent status strip: DEMO in presentation mode, lifecycle in live mode */}
      <div className="sticky top-0 z-40">
        <div className="on-dark bg-charcoal text-on-dark">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-1.5 text-xs md:px-6">
            <p className="flex min-w-0 items-center gap-2">
              {LIVE ? (
                <>
                  <span className="shrink-0 rounded-xs bg-orange px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-charcoal uppercase">{t(lifecycleLabel(extra?.lifecycle))}</span>
                  <span className="hidden truncate text-on-dark-muted sm:inline">
                    {user?.isFixture ? t('Зохиомол туршилтын бүртгэл · бодит оролцогч биш', 'Fictional test account · not a real participant') : t('Огноо, байршил баталгаажаагүй', 'Date and venue not confirmed')}
                  </span>
                </>
              ) : (
                <>
                  <span className="shrink-0 rounded-xs bg-orange px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-charcoal">{t('DEMO / ТӨСЛИЙН КОНЦЕПЦ', 'DEMO / PROJECT CONCEPT')}</span>
                  <span className="hidden truncate text-on-dark-muted sm:inline">{t('Зохиомол өгөгдөл · зөвхөн энэ браузерт · нэвтрэлт, сервер, бодит бүртгэл байхгүй', 'Fictional data · this browser only · no login, server or real registration')}</span>
                </>
              )}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <DemoResetButton />
            </div>
          </div>
          {recoveredFromCorruption && (
            <p role="status" className="border-t border-charcoal-3 bg-warning-soft px-4 py-1.5 text-center text-xs font-semibold text-warning">
              {t('Хадгалсан demo өгөгдөл уншигдахгүй байсан тул анхны төлөвт аюулгүй сэргээлээ.', 'Saved demo data could not be read, so the demo was safely reset to its starting state.')}
            </p>
          )}
          {LIVE && offline && user && (
            <p role="alert" className="border-t border-charcoal-3 bg-danger-soft px-4 py-1.5 text-center text-xs font-semibold text-danger">
              {t('Сервертэй холболт тасарлаа — харагдаж буй өгөгдөл хуучирсан байж болно.', 'Connection to the server was lost — what you see may be out of date.')}
            </p>
          )}
        </div>

        <header className="border-b border-line bg-cream/95 backdrop-blur-[2px]">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/" className="-m-1 flex items-center gap-2 rounded p-1" aria-label={t('Олон нийтийн сайт руу буцах', 'Back to the public site')}>
                <BrandMark size={28} />
                <span className="font-display hidden text-[15px] leading-[0.85] font-extrabold uppercase sm:block">
                  Hack the
                  <br />
                  Darkhan
                </span>
              </Link>
              <span aria-hidden className="hidden h-8 w-px bg-line-strong sm:block" />
              <nav aria-label={t('Байршил', 'Breadcrumb')} className="min-w-0">
                <ol className="flex items-center gap-1 text-sm">
                  <li className="hidden text-muted md:block">Эвентийн хэсэг</li>
                  <li aria-hidden className="hidden text-muted md:block">
                    <ChevronRight className="size-4" />
                  </li>
                  <li key={ws.id} className="anim-rise hidden truncate font-bold sm:block">
                    {t(ws.label)}
                  </li>
                </ol>
              </nav>
            </div>
            <div className="flex items-center gap-2">
              {LIVE ? (
                <>
                  {other.length > 0 && <details className="relative">
                    <summary className="btn btn-sm btn-outline cursor-pointer">{t('Системүүд', 'Portals')}</summary>
                    <div className="absolute right-0 top-full z-50 mt-2 grid min-w-48 gap-1 rounded-md border border-line bg-paper p-2 shadow-lg">
                      {other.map((w) => <Link key={w.id} href={w.home} className="btn btn-sm btn-ghost justify-start">{t(w.label)}</Link>)}
                    </div>
                  </details>}
                  <UserMenu />
                </>
              ) : (
                <>
                  <RoleSwitcher current={ws} />
                  <Link href="/demo" className="btn btn-sm btn-ghost hidden md:inline-flex">
                    <ClipboardCheck className="size-4" aria-hidden /> {t('Аялал', 'Tour')}
                  </Link>
                </>
              )}
            </div>
          </div>
          {/* Mobile: workspaces (live) or the current workspace's pages as tabs — never hidden */}
          {(LIVE || ws.links.length > 1) && (
            <nav aria-label={t(`${ws.label.mn} хуудсууд`, `${ws.label.en} pages`)} className="scroll-region overflow-x-auto border-t border-line lg:hidden">
              <ul className="flex min-w-max gap-1 px-3">
                {(LIVE ? visible.flatMap((w) => w.links) : ws.links).map((x) => {
                  const active = pathname === x.href;
                  return (
                    <li key={x.href}>
                      <Link href={x.href} aria-current={active ? 'page' : undefined} className={cx('relative inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold transition-colors', active ? 'text-charcoal' : 'text-muted')}>
                        <x.icon className="size-4" aria-hidden />
                        {t(x.label)}
                        <span aria-hidden className={cx('absolute inset-x-2 bottom-0 h-0.5 origin-left bg-orange transition-transform duration-300', active ? 'scale-x-100' : 'scale-x-0')} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </header>
      </div>

      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 md:px-6">
        {/* Desktop side nav — grouped by role (Proximity + Common region) */}
        <aside className="sticky top-[109px] hidden h-[calc(100dvh-109px)] w-56 shrink-0 overflow-y-auto py-6 lg:block" aria-label={t('Ажлын орчин', 'Workspaces')}>
          <nav aria-label={t('Дүрийн ажлын орчин', 'Role workspaces')}>
            {visible.map((w) => (
              <div key={w.id} className="mb-4">
                <p className={cx('eyebrow mb-1 px-2 transition-colors', w.id === ws.id ? 'text-charcoal' : 'text-muted')}>{t(w.label)}</p>
                <ul>
                  {w.links.map((x) => {
                    const active = pathname === x.href;
                    return (
                      <li key={x.href}>
                        <Link href={x.href} aria-current={active ? 'page' : undefined} className={cx('nav-item flex min-h-10 items-center gap-2.5 overflow-hidden rounded-sm px-2.5 text-sm font-semibold', active ? 'bg-charcoal text-paper' : 'text-charcoal/80 hover:bg-cream-deep hover:text-charcoal')}>
                          <x.icon className={cx('size-4', active ? 'text-orange' : 'text-muted')} aria-hidden />
                          {t(x.label)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          {!LIVE && <p className="mt-6 border-t border-line px-2 pt-4 text-xs leading-5 text-muted">{t('Дүр солих нь нэвтрэлт биш — танилцуулгын симуляц.', 'Switching roles is not a login — it is a presentation simulation.')}</p>}
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 py-6 outline-none lg:py-8">
          <PageEnter>{LIVE ? <LiveGate ws={ws}>{children}</LiveGate> : children}</PageEnter>
          <TourSpacer />
        </main>
      </div>
      <TourBar />
    </div>
  );
}

export function PageHeader({ eyebrow, title, lede, actions, status }: { eyebrow: ReactNode; title: ReactNode; lede?: ReactNode; actions?: ReactNode; status?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="eyebrow flex flex-wrap items-center gap-2 text-muted">
          {eyebrow}
          {status}
        </p>
        <h1 className="font-display mt-2 text-[2.25rem] leading-[0.95] font-extrabold uppercase sm:text-[2.6rem]">{title}</h1>
        {lede && <p className="mt-2 max-w-2xl text-[0.9375rem] leading-6 text-muted">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
