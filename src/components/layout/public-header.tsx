'use client';

// One navigation bar for the public site. Desktop: links with a single indicator that slides between
// them, then sign-in and the registration action. Below 1024px the links move into a full-screen menu
// that opens with the three rays of the mark.
import { ArrowUpRight, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Wordmark } from '@/components/brand/brand';
import { MiniSculpture, RayBurst, type MiniPose } from '@/components/signal/signal';
import { cx } from '@/components/ui/primitives';
import { LIVE } from '@/lib/app-mode';
import { useRegistrationEntry } from '@/features/landing/entry-action';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

// Each destination re-poses the three rays of the mark (same shapes, different arrangement).
const ray = (x: number, y: number, r: number, s: number) => ({ x, y, r, s });
const MENU: { href: string; label: L; short?: L; pose: MiniPose }[] = [
  { href: '/', label: l('Нүүр', 'Home'), pose: [ray(-27, 27, -73, 0.62), ray(-27, 27, -43, 0.62), ray(-27, 27, -15, 0.62)] },
  { href: '/about', label: l('Хакатоны тухай', 'About'), short: l('Тухай', 'About'), pose: [ray(-6, 30, -118, 0.52), ray(-2, 32, -68, 0.6), ray(4, 30, -18, 0.52)] },
  { href: '/tracks', label: l('Чиглэлүүд', 'Tracks'), pose: [ray(-26, 30, -97, 0.56), ray(0, 30, -90, 0.6), ray(26, 30, -83, 0.56)] },
  { href: '/schedule', label: l('Хуваарь', 'Schedule'), pose: [ray(0, 2, -90, 0.5), ray(0, 2, 30, 0.38), ray(0, 2, 150, 0.26)] },
  { href: '/projects', label: l('Төслүүд', 'Projects'), pose: [ray(-29, -22, 0, 0.58), ray(-29, 0, 0, 0.58), ray(-29, 22, 0, 0.58)] },
  { href: '/faq', label: l('Түгээмэл асуулт', 'FAQ'), short: l('Асуулт', 'FAQ'), pose: [ray(-30, 28, -64, 0.66), ray(2, 28, -64, 0.42), ray(22, 28, -64, 0.24)] },
];
const NAV = MENU.slice(1);

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function PublicHeader() {
  const pathname = usePathname();
  const { t, lang } = useLang();
  const cta = useRegistrationEntry();
  const { user, hydrated } = useDemo();
  // Signed-out visitors get a quiet sign-in link beside the main action (unless that action is sign-in).
  const showLogin = LIVE && hydrated && !user && cta.href !== '/login';
  // Menu state is tied to the path it was opened on, so navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = useCallback(() => setOpenOn(null), []);

  // ── desktop: one indicator that slides to the hovered / active link ──
  const listRef = useRef<HTMLUListElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const target = hover ?? (NAV.some((n) => n.href === pathname) ? pathname : null);
  useIsoLayoutEffect(() => {
    const measure = () => {
      const el = target ? listRef.current?.querySelector<HTMLElement>(`[data-nav="${target}"]`) : null;
      const li = el?.parentElement;
      setPill(el && li ? { x: li.offsetLeft + 14, w: li.offsetWidth - 28 } : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [target, lang]);

  // ── the bar gains a hairline once the page has moved ──
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  // ── menu: Esc closes, focus is trapped inside and returns to the trigger, the page keeps its scroll ──
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) triggerRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close();
      if (e.key !== 'Tab') return;
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    // the menu only exists below the desktop breakpoint: leaving it closes the menu
    const wide = window.matchMedia('(min-width: 1024px)');
    const onWide = () => wide.matches && close();
    wide.addEventListener('change', onWide);
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    const id = window.setTimeout(() => menuRef.current?.querySelector<HTMLElement>('.sm-link')?.focus(), 60);
    return () => {
      window.clearTimeout(id);
      wide.removeEventListener('change', onWide);
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [open, close]);

  const shown = MENU.find((m) => m.href === (preview ?? pathname)) ?? MENU[0];

  return (
    <header className="sticky top-0 z-40">
      {/* Presentation build only: every page says it is a concept with fictional data. */}
      {!LIVE && (
        <div className="on-dark bg-charcoal text-on-dark">
          <p className="wrap flex items-center gap-2 py-1.5 text-xs">
            <span className="shrink-0 rounded-xs bg-orange px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-charcoal">{t('ТӨСЛИЙН КОНЦЕПЦ', 'PROJECT CONCEPT')}</span>
            <span className="truncate text-on-dark-muted">{cta.status}</span>
          </p>
        </div>
      )}
      <div className={cx('site-bar relative border-b bg-cream/85 backdrop-blur-md transition-colors duration-300', scrolled ? 'border-line' : 'border-transparent')}>
        <nav className="wrap flex h-16 items-center justify-between gap-4" aria-label={t('Үндсэн цэс', 'Main menu')}>
          <Link href="/" className="-m-1 rounded-md p-1" aria-label={t('HACK THE DARKHAN нүүр хуудас', 'HACK THE DARKHAN homepage')}>
            <Wordmark />
          </Link>
          <ul ref={listRef} className="relative hidden items-center gap-1 lg:flex" onMouseLeave={() => setHover(null)}>
            <span aria-hidden className="nav-pill" style={{ '--pill-x': `${pill?.x ?? 0}px`, '--pill-w': pill?.w ?? 0, opacity: pill ? 1 : 0 } as CSSProperties} />
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <li key={n.href} className="relative">
                  <Link
                    href={n.href}
                    data-nav={n.href}
                    aria-current={active ? 'page' : undefined}
                    onMouseEnter={() => setHover(n.href)}
                    onFocus={() => setHover(n.href)}
                    onBlur={() => setHover(null)}
                    className={cx('inline-flex h-9 items-center rounded-full px-3.5 text-[0.9rem] font-medium whitespace-nowrap transition-colors duration-200', active ? 'text-charcoal' : 'text-muted hover:text-charcoal')}
                  >
                    {t(n.short ?? n.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-1.5">
            {showLogin && (
              <Link href="/login" className="btn btn-sm btn-ghost hidden sm:inline-flex">
                {t('Нэвтрэх', 'Sign in')}
              </Link>
            )}
            <Link href={cta.href} className="btn btn-sm btn-primary">
              {cta.label}
            </Link>
            <button
              ref={triggerRef}
              type="button"
              className="burger inline-flex size-11 items-center justify-center rounded-md transition-colors hover:bg-cream-deep lg:hidden"
              aria-expanded={open}
              aria-controls="site-menu"
              aria-label={t('Цэс нээх', 'Open menu')}
              onClick={() => {
                setPreview(null);
                setOpenOn(pathname);
              }}
            >
              <span aria-hidden className="flex flex-col gap-1.5">
                <i />
                <i />
              </span>
            </button>
          </div>
        </nav>
      </div>

      {/* Full-screen menu: three rays burst from the trigger corner and become the surface. */}
      <div ref={menuRef} id="site-menu" role="dialog" aria-modal="true" aria-label={t('Сайтын цэс', 'Site menu')} data-open={open ? '' : undefined} inert={!open} className="site-menu on-dark text-on-dark">
        <RayBurst phase={open ? 'cover' : 'idle'} origin="tr" className="burst-menu" />
        <div className="sm-surface" />
        <div className="wrap relative z-10 flex h-full flex-col">
          <div className="sm-item flex h-16 shrink-0 items-center justify-between" style={{ '--i': 0 } as CSSProperties}>
            <Wordmark invert />
            <button type="button" onClick={close} className="-mr-2 inline-flex size-11 items-center justify-center rounded-md transition-colors hover:bg-charcoal-3" aria-label={t('Цэс хаах', 'Close menu')}>
              <X className="size-6" aria-hidden />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto md:grid-cols-12">
            <ul className="sm-list self-center py-4 md:col-span-7" onMouseLeave={() => setPreview(null)}>
              {MENU.map((m, i) => {
                const active = pathname === m.href;
                return (
                  <li key={m.href} className="sm-item border-b border-charcoal-3" style={{ '--i': i + 1 } as CSSProperties}>
                    <Link
                      href={m.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={active ? close : undefined}
                      onMouseEnter={() => setPreview(m.href)}
                      onFocus={() => setPreview(m.href)}
                      className="sm-link group flex min-h-14 items-center justify-between gap-4 outline-offset-4"
                    >
                      <span className="sm-label text-[clamp(1.5rem,6.4vw,2.25rem)] leading-tight font-semibold tracking-[-0.02em]">{t(m.label)}</span>
                      <ArrowUpRight className={cx('size-5 shrink-0 transition-opacity duration-200', active ? 'text-orange' : 'text-on-dark-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')} aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* the mark re-arranges itself for the destination in focus */}
            <div aria-hidden className="sm-item relative hidden items-center justify-center md:col-span-5 md:flex" style={{ '--i': 3 } as CSSProperties}>
              <MiniSculpture pose={shown.pose} className="aspect-square w-[min(100%,46svh)] text-orange" />
            </div>
          </div>

          <div className="sm-item grid shrink-0 grid-cols-2 items-center gap-2 py-5" style={{ '--i': MENU.length + 1 } as CSSProperties}>
            {showLogin ? (
              <Link href="/login" onClick={pathname === '/login' ? close : undefined} className="btn btn-lg border border-charcoal-3 text-on-dark hover:border-on-dark">
                {t('Нэвтрэх', 'Sign in')}
              </Link>
            ) : (
              <MiniSculpture pose={shown.pose} className="size-12 text-orange md:hidden" />
            )}
            <Link href={cta.href} onClick={pathname === cta.href ? close : undefined} className={cx('btn btn-lg btn-primary', !showLogin && 'col-start-2 justify-self-end')}>
              {cta.label}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
