'use client';

import { ClipboardCheck, Gavel, Home, KeyRound, LifeBuoy, LayoutDashboard, LayoutGrid, LogOut, MessagesSquare, Monitor, Package, QrCode, RotateCcw, Send, ShieldAlert, Sparkles, UserPlus, UserRound, Users, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BrandMark, Wordmark } from '@/components/brand/brand';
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
  id: 'hub' | 'applicant' | 'builder' | 'crew' | 'judge' | 'organizer';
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
      <span aria-hidden className="hidden text-xs font-medium text-muted xl:inline">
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

function SignOutButton() {
  const { refresh } = useDemo();
  const { t } = useLang();
  const router = useRouter();
  return (
    <button
      type="button"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-cream-deep hover:text-charcoal"
      aria-label={t('Гарах', 'Sign out')}
      onClick={async () => {
        await signOut();
        await refresh();
        router.replace('/');
      }}
    >
      <LogOut className="size-4" aria-hidden />
    </button>
  );
}

function UserMenu() {
  const { user } = useDemo();
  if (!user) return null;
  return (
    <div className="flex items-center gap-1">
      <Link href="/account" className="btn btn-sm btn-ghost max-w-40" title={user.email}>
        <UserRound className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{user.displayName}</span>
      </Link>
      <SignOutButton />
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
    if (needLogin) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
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
      <div role="alert" className="anim-rise mx-auto max-w-md surface p-8 text-center">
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
      <div role="alert" className="anim-rise mx-auto max-w-md surface p-8 text-center">
        <KeyRound className="mx-auto size-8 text-orange-ink" aria-hidden />
        <p className="mt-3 text-lg font-bold">{t('Хоёр алхамт баталгаажуулалт шаардлагатай', 'Two-step verification required')}</p>
        <p className="mt-1 text-sm text-muted">{t('Ажилтны эрх нээгдэхийн тулд баталгаажуулах аппын кодоо оруулна уу.', 'Enter the code from your authenticator app to unlock staff access.')}</p>
        <Link href="/account#security" className="btn btn-primary mt-4">{t('Код оруулах', 'Enter code')}</Link>
      </div>
    );
  if (!allowed(ws, user?.roles))
    return (
      <div role="alert" className="anim-rise mx-auto max-w-md surface p-8 text-center">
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

/** Sidebar navigation: workspaces the user may open, one marker that slides to the active page. */
function SideNav({ visible, ws }: { visible: Workspace[]; ws: Workspace }) {
  const pathname = usePathname();
  const { t } = useLang();
  const ref = useRef<HTMLElement>(null);
  const [marker, setMarker] = useState<{ y: number; h: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector<HTMLElement>('[aria-current="page"]');
      setMarker(el ? { y: el.offsetTop, h: el.offsetHeight } : null);
    };
    measure();
    // labels and groups arrive with the session and the fonts: follow every size change of the list
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (ro && ref.current) ro.observe(ref.current);
    return () => ro?.disconnect();
  }, [pathname, visible.length]);
  return (
    <nav ref={ref} aria-label={t('Дүрийн ажлын орчин', 'Role workspaces')} className="relative">
      <span aria-hidden className="side-marker" style={{ '--marker-y': `${marker?.y ?? 0}px`, height: marker?.h ?? 0, opacity: marker ? 1 : 0 } as CSSProperties} />
      {visible.map((w) => (
        <div key={w.id} className="mb-5">
          {visible.length > 1 && <p className={cx('mb-1 px-3 text-xs font-medium transition-colors', w.id === ws.id ? 'text-charcoal' : 'text-muted')}>{t(w.label)}</p>}
          <ul>
            {w.links.map((x) => {
              const active = pathname === x.href;
              return (
                <li key={x.href}>
                  <Link href={x.href} aria-current={active ? 'page' : undefined} className={cx('nav-item relative flex min-h-10 items-center gap-3 rounded-md px-3 text-[0.9rem] font-medium transition-colors', active ? 'text-charcoal' : 'text-muted hover:text-charcoal')}>
                    <x.icon className={cx('size-[1.125rem] shrink-0', active ? 'text-orange-ink' : '')} aria-hidden />
                    {t(x.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ws = workspaceFor(pathname);
  const { recoveredFromCorruption, user, extra, offline } = useDemo();
  const { t } = useLang();
  const visible = WORKSPACES.filter((w) => allowed(w, user?.roles));
  const lifecycle = LIVE ? t(lifecycleLabel(extra?.lifecycle)) : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper lg:flex" aria-label={t('Ажлын орчин', 'Workspaces')}>
        <div className="flex h-16 shrink-0 items-center px-5">
          <Link href="/" className="-m-1 rounded-md p-1" aria-label={t('Олон нийтийн сайт руу буцах', 'Back to the public site')}>
            <Wordmark size="sm" />
          </Link>
        </div>
        <div className="scroll-region min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
          <SideNav visible={visible} ws={ws} />
          {!LIVE && <p className="mt-2 border-t border-line px-3 pt-4 text-xs leading-5 text-muted">{t('Дүр солих нь нэвтрэлт биш — танилцуулгын симуляц.', 'Switching roles is not a login — it is a presentation simulation.')}</p>}
        </div>
        {LIVE && user && (
          <div className="shrink-0 border-t border-line p-2.5">
            <div className="flex items-center gap-1">
              <Link href="/account" className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2.5 transition-colors hover:bg-cream-deep" title={user.email}>
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-orange-soft text-sm font-semibold text-orange-ink">
                  {user.displayName.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{user.displayName}</span>
                  <span className="block truncate text-xs text-muted">{t('Тохиргоо', 'Settings')}</span>
                </span>
              </Link>
              <SignOutButton />
            </div>
          </div>
        )}
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-40">
          {!LIVE && (
            <div className="on-dark bg-charcoal text-on-dark">
              <div className="flex items-center justify-between gap-3 px-4 py-1.5 text-xs md:px-6">
                <p className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-xs bg-orange px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-charcoal">{t('DEMO / ТӨСЛИЙН КОНЦЕПЦ', 'DEMO / PROJECT CONCEPT')}</span>
                  <span className="hidden truncate text-on-dark-muted sm:inline">{t('Зохиомол өгөгдөл · зөвхөн энэ браузерт · нэвтрэлт, сервер, бодит бүртгэл байхгүй', 'Fictional data · this browser only · no login, server or real registration')}</span>
                </p>
                <DemoResetButton />
              </div>
            </div>
          )}
          {recoveredFromCorruption && (
            <p role="status" className="bg-warning-soft px-4 py-1.5 text-center text-xs font-semibold text-warning">
              {t('Хадгалсан demo өгөгдөл уншигдахгүй байсан тул анхны төлөвт аюулгүй сэргээлээ.', 'Saved demo data could not be read, so the demo was safely reset to its starting state.')}
            </p>
          )}
          {LIVE && offline && user && (
            <p role="alert" className="bg-danger-soft px-4 py-1.5 text-center text-xs font-semibold text-danger">
              {t('Сервертэй холболт тасарлаа — харагдаж буй өгөгдөл хуучирсан байж болно.', 'Connection to the server was lost — what you see may be out of date.')}
            </p>
          )}

          <header className="border-b border-line bg-cream/90 backdrop-blur-md">
            <div className="flex h-14 items-center justify-between gap-3 px-4 md:px-6 lg:h-16 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <Link href="/" className="-m-1 rounded-md p-1 lg:hidden" aria-label={t('Олон нийтийн сайт руу буцах', 'Back to the public site')}>
                  <BrandMark size={28} />
                </Link>
                <p key={ws.id} className="anim-rise truncate text-sm font-semibold lg:text-[0.9375rem]">
                  {t(ws.label)}
                </p>
                {lifecycle && (
                  <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-muted sm:inline-flex">
                    <span aria-hidden className="size-1.5 rounded-full bg-orange" />
                    {lifecycle}
                  </span>
                )}
                {LIVE && user?.isFixture && <span className="hidden truncate text-xs text-muted xl:inline">{t('Зохиомол туршилтын бүртгэл · бодит оролцогч биш', 'Fictional test account · not a real participant')}</span>}
              </div>
              <div className="flex items-center gap-2">
                {LIVE ? (
                  <div className="lg:hidden">
                    <UserMenu />
                  </div>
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
            {/* Below the desktop breakpoint the same pages are a scrolling tab row — never hidden */}
            {(LIVE || ws.links.length > 1) && (
              <nav aria-label={t(`${ws.label.mn} хуудсууд`, `${ws.label.en} pages`)} className="scroll-region overflow-x-auto border-t border-line lg:hidden">
                <ul className="flex min-w-max gap-1 px-2">
                  {(LIVE ? visible.flatMap((w) => w.links) : ws.links).map((x) => {
                    const active = pathname === x.href;
                    return (
                      <li key={x.href}>
                        <Link href={x.href} aria-current={active ? 'page' : undefined} className={cx('relative inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium transition-colors', active ? 'text-charcoal' : 'text-muted')}>
                          <x.icon className={cx('size-4', active && 'text-orange-ink')} aria-hidden />
                          {t(x.label)}
                          <span aria-hidden className={cx('absolute inset-x-3 bottom-0 h-0.5 origin-left rounded-full bg-orange transition-transform duration-300', active ? 'scale-x-100' : 'scale-x-0')} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
          </header>
        </div>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1180px] min-w-0 px-4 py-6 outline-none md:px-6 lg:px-8 lg:py-8">
          <PageEnter>{LIVE ? <LiveGate ws={ws}>{children}</LiveGate> : children}</PageEnter>
          <TourSpacer />
        </main>
      </div>
      <TourBar />
    </div>
  );
}

/** Page title inside the platform. `eyebrow` is accepted for older callers and no longer shown. */
export function PageHeader({ title, lede, actions, status }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode; actions?: ReactNode; status?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1 className="h-page">{title}</h1>
          {status}
        </div>
        {lede && <p className="mt-1.5 max-w-2xl text-[0.9375rem] leading-6 text-muted">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
