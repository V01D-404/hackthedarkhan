'use client';

import { ArrowUpRight, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Wordmark } from '@/components/brand/brand';
import { MiniSculpture, RayBurst, type MiniPose } from '@/components/signal/signal';
import { LangSwitch } from '@/components/ui/lang-switch';
import { cx } from '@/components/ui/primitives';
import { LIVE } from '@/lib/app-mode';
import { EVENT } from '@/lib/demo/config';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const NAV = [
  { href: '/about', label: l('Тухай', 'About') },
  { href: '/tracks', label: l('Чиглэлүүд', 'Tracks') },
  { href: '/schedule', label: l('Хуваарь', 'Schedule') },
  { href: '/projects', label: l('Төслүүд', 'Projects') },
  { href: '/faq', label: l('FAQ', 'FAQ') },
];

// Each destination re-poses the three rays of the mark (same shapes, different arrangement).
const ray = (x: number, y: number, r: number, s: number) => ({ x, y, r, s });
const MENU: { href: string; label: L; note: L; pose: MiniPose }[] = [
  { href: '/', label: l('Нүүр', 'Home'), note: l('Анхны дохио', 'The first signal'), pose: [ray(-27, 27, -73, 0.62), ray(-27, 27, -43, 0.62), ray(-27, 27, -15, 0.62)] },
  { href: '/about', label: l('Тухай', 'About'), note: l('Төслийн санал', 'The proposal'), pose: [ray(-6, 30, -118, 0.52), ray(-2, 32, -68, 0.6), ray(4, 30, -18, 0.52)] },
  { href: '/tracks', label: l('Чиглэлүүд', 'Tracks'), note: l('Гурван чиглэл', 'Three tracks'), pose: [ray(-26, 30, -97, 0.56), ray(0, 30, -90, 0.6), ray(26, 30, -83, 0.56)] },
  { href: '/schedule', label: l('Хуваарь', 'Schedule'), note: l('08:00 → 20:00', '08:00 → 20:00'), pose: [ray(0, 2, -90, 0.5), ray(0, 2, 30, 0.38), ray(0, 2, 150, 0.26)] },
  { href: '/projects', label: l('Төслүүд', 'Projects'), note: l('Төслийн галерей', 'Project gallery'), pose: [ray(-29, -22, 0, 0.58), ray(-29, 0, 0, 0.58), ray(-29, 22, 0, 0.58)] },
  { href: '/faq', label: l('FAQ', 'FAQ'), note: l('Асуулт, хариулт', 'Questions, answers'), pose: [ray(-30, 28, -64, 0.66), ray(2, 28, -64, 0.42), ray(22, 28, -64, 0.24)] },
];

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function PublicHeader() {
  const pathname = usePathname();
  const { t, lang } = useLang();
  const { user } = useDemo();
  // Menu state is tied to the path it was opened on, so navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = useCallback(() => setOpenOn(null), []);

  // ── desktop: one indicator that slides to the hovered / active link (Continuity) ──
  const listRef = useRef<HTMLUListElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const target = hover ?? (NAV.some((n) => n.href === pathname) ? pathname : null);
  useIsoLayoutEffect(() => {
    const measure = () => {
      const el = target ? listRef.current?.querySelector<HTMLElement>(`[data-nav="${target}"]`) : null;
      setPill(el ? { x: el.offsetLeft + 12, w: el.offsetWidth - 24 } : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [target, lang]);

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
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    const id = window.setTimeout(() => menuRef.current?.querySelector<HTMLElement>('.sm-link')?.focus(), 60);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [open, close]);

  const cta = LIVE ? (user ? { href: '/demo', label: t('Платформ', 'Platform') } : { href: '/login', label: t('Нэвтрэх', 'Sign in') }) : { href: '/demo', label: t('Demo үзэх', 'View demo') };
  const shown = MENU.find((m) => m.href === (preview ?? pathname)) ?? MENU[0];

  return (
    <header className="sticky top-0 z-40">
      {/* Honest status strip — present on every public page */}
      <div className="on-dark border-b border-charcoal/10 bg-charcoal text-on-dark">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-3 px-4 py-1.5 text-xs md:px-8 xl:px-12">
          <p className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-xs bg-orange px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-charcoal">{t('ТӨСЛИЙН КОНЦЕПЦ', 'PROJECT CONCEPT')}</span>
            <span className="truncate text-on-dark-muted">
              {t(EVENT.monthLabel)} · {t(EVENT.dateStatus)} · {t('Бодит бүртгэл нээгдээгүй', 'Real registration not open')}
            </span>
          </p>
          <LangSwitch tone="dark" />
        </div>
      </div>
      <div className="relative border-b border-line bg-cream/95 backdrop-blur-[2px]">
        <nav className="mx-auto flex h-16 max-w-[1680px] items-center justify-between gap-4 px-4 md:px-8 xl:px-12" aria-label={t('Үндсэн цэс', 'Main menu')}>
          <Link href="/" className="-m-1 rounded p-1 transition-transform duration-200 hover:-rotate-2" aria-label={t('HACK THE DARKHAN нүүр хуудас', 'HACK THE DARKHAN homepage')}>
            <Wordmark />
          </Link>
          <ul ref={listRef} className="relative hidden items-center lg:flex" onMouseLeave={() => setHover(null)}>
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    data-nav={n.href}
                    aria-current={active ? 'page' : undefined}
                    onMouseEnter={() => setHover(n.href)}
                    onFocus={() => setHover(n.href)}
                    onBlur={() => setHover(null)}
                    className={cx('inline-flex min-h-11 items-center px-3 text-[0.9375rem] font-semibold transition-colors duration-200', active || hover === n.href ? 'text-charcoal' : 'text-muted')}
                  >
                    {t(n.label)}
                  </Link>
                </li>
              );
            })}
            <span aria-hidden className="nav-pill" style={{ '--pill-x': `${pill?.x ?? 0}px`, '--pill-w': pill?.w ?? 0, opacity: pill ? 1 : 0 } as CSSProperties} />
          </ul>
          <div className="flex items-center gap-2">
            <Link href={cta.href} className="btn btn-sm btn-primary">
              {cta.label}
            </Link>
            <button
              ref={triggerRef}
              type="button"
              className="burger inline-flex h-11 items-center gap-3 rounded-sm border border-line-strong px-3 transition-colors hover:border-charcoal"
              aria-expanded={open}
              aria-controls="site-menu"
              aria-label={t('Цэс нээх', 'Open menu')}
              onClick={() => {
                setPreview(null);
                setOpenOn(pathname);
              }}
            >
              <span aria-hidden className="hidden text-[0.9375rem] font-semibold sm:inline">
                {t('Цэс', 'Menu')}
              </span>
              <span aria-hidden className="flex flex-col gap-1.5">
                <i />
                <i />
              </span>
            </button>
          </div>
        </nav>
        {/* reading progress (scroll-driven, decorative) */}
        <span aria-hidden className="scroll-progress absolute inset-x-0 bottom-[-1px] h-[2px] bg-orange" />
      </div>

      {/* Full-screen menu: three rays burst from the trigger corner and become the surface. */}
      <div ref={menuRef} id="site-menu" role="dialog" aria-modal="true" aria-label={t('Сайтын цэс', 'Site menu')} data-open={open ? '' : undefined} inert={!open} className="site-menu on-dark text-on-dark">
        <RayBurst phase={open ? 'cover' : 'idle'} origin="tr" className="burst-menu" />
        <div className="sm-surface" />
        <div className="relative z-10 mx-auto flex h-full max-w-[1680px] flex-col px-4 md:px-8 xl:px-12">
          <div className="sm-item flex h-[6.5rem] shrink-0 items-end justify-between pb-3" style={{ '--i': 0 } as CSSProperties}>
            <p className="eyebrow text-on-dark-muted">
              {t(EVENT.monthLabel)} · {t(EVENT.city)}
            </p>
            <button type="button" onClick={close} className="inline-flex h-11 items-center gap-3 rounded-sm border border-charcoal-3 px-3 text-[0.9375rem] font-semibold transition-colors hover:border-on-dark" aria-label={t('Цэс хаах', 'Close menu')}>
              <span aria-hidden className="hidden sm:inline">
                {t('Хаах', 'Close')}
              </span>
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto border-t border-charcoal-3 lg:grid-cols-12 lg:overflow-visible">
            <ul className="sm-list self-center py-4 lg:col-span-7" onMouseLeave={() => setPreview(null)}>
              {MENU.map((m, i) => {
                const active = pathname === m.href;
                return (
                  <li key={m.href} className="sm-item" style={{ '--i': i + 1 } as CSSProperties}>
                    <Link
                      href={m.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={close}
                      onMouseEnter={() => setPreview(m.href)}
                      onFocus={() => setPreview(m.href)}
                      className="sm-link group flex items-baseline gap-4 py-1 outline-offset-4 sm:gap-6"
                    >
                      <span className="w-6 font-mono text-xs text-on-dark-muted tabular-nums">{String(i).padStart(2, '0')}</span>
                      <span className="sm-label font-display text-[clamp(2.6rem,min(9.5vw,10.5svh),6.75rem)] leading-[0.92] font-extrabold uppercase">{t(m.label)}</span>
                      <ArrowUpRight className="size-6 self-center text-on-dark-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* preview: the mark re-arranges itself for the destination under the pointer */}
            <div aria-hidden className="sm-item relative hidden items-center justify-center lg:col-span-5 lg:flex" style={{ '--i': 3 } as CSSProperties}>
              <MiniSculpture pose={shown.pose} className="aspect-square w-[min(100%,58svh)] text-orange" />
              <p key={shown.href} className="swap-in font-display absolute bottom-[8%] left-0 text-3xl leading-none font-extrabold uppercase">
                {t(shown.note)}
              </p>
            </div>
          </div>

          <div className="sm-item flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-charcoal-3 py-5" style={{ '--i': MENU.length + 1 } as CSSProperties}>
            <span className="flex items-center gap-4">
              <MiniSculpture pose={shown.pose} className="size-12 text-orange lg:hidden" />
              <LangSwitch tone="dark" size="lg" />
            </span>
            <span className="flex items-center gap-2">
              <Link href="/about#proposal" onClick={close} className="btn border border-charcoal-3 text-on-dark hover:border-on-dark">
                {t('Төслийн санал', 'Proposal')}
              </Link>
              <Link href={cta.href} onClick={close} className="btn btn-primary">
                {cta.label}
              </Link>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
