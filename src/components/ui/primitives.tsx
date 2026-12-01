import { LIVE } from '@/lib/app-mode';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { CATEGORIES, skillLabel } from '@/lib/demo/config';
import { Num } from '@/components/motion/num';
import { T } from '@/lib/i18n/lang';
import type { CategoryId, Skill } from '@/lib/demo/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'dark' | 'outline' | 'cobalt' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';
const btn = (v: Variant, s: Size, extra?: string) => cx('btn', `btn-${v}`, s !== 'md' && `btn-${s}`, extra);

export function Button({ variant = 'outline', size = 'md', className, type = 'button', ...rest }: ComponentProps<'button'> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={btn(variant, size, className)} {...rest} />;
}

export function ButtonLink({ variant = 'outline', size = 'md', className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={btn(variant, size, className)} {...rest} />;
}

// ---------- Status (one shape, mono caps, tone = meaning) ----------
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'pending' | 'demo' | 'live';
const toneClass: Record<Tone, string> = {
  neutral: 'bg-paper text-muted border-line',
  info: 'bg-cream-deep text-charcoal border-line',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  pending: 'bg-warning-soft text-warning border-transparent',
  demo: 'bg-charcoal text-orange border-line-strong',
  live: 'bg-paper text-charcoal border-line-strong',
};
const dotClass: Record<Tone, string> = {
  neutral: 'bg-muted',
  info: 'bg-muted',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  pending: 'bg-warning',
  demo: 'bg-orange',
  live: 'bg-charcoal',
};

export function StatusTag({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs leading-5 font-medium whitespace-nowrap', toneClass[tone], className)}>
      <span aria-hidden className={cx('size-1.5 rounded-full', dotClass[tone], tone === 'pending' && 'ring-1 ring-warning bg-transparent')} />
      {children}
    </span>
  );
}

/** Marks fictional presentation data. Renders nothing in live mode, where data is real. */
export const DemoTag = ({ className, children = 'DEMO' }: { className?: string; children?: ReactNode }) =>
  LIVE ? null : (
    <StatusTag tone="demo" className={className}>
      {children}
    </StatusTag>
  );

// ---------- Track identity (same swatch everywhere) ----------
export const trackSwatch: Record<CategoryId, string> = {
  digital: 'bg-charcoal',
  engineering: 'bg-muted',
  open: 'bg-orange',
};

export function TrackTag({ id, className, long = false }: { id: CategoryId; className?: string; long?: boolean }) {
  const c = CATEGORIES.find((x) => x.id === id);
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs leading-5 font-medium text-charcoal whitespace-nowrap', className)}>
      <span aria-hidden className={cx('size-2 rounded-full', trackSwatch[id] ?? 'bg-charcoal')} />
      {c ? (long ? c.name : c.short) : id}
    </span>
  );
}

export function SkillTag({ skill, highlight = false }: { skill: Skill; highlight?: boolean }) {
  return (
    <span className={cx('inline-flex items-center rounded-full border px-2 py-0.5 text-xs leading-4 font-medium', highlight ? 'border-orange bg-orange-soft text-orange-ink' : 'border-line bg-cream text-charcoal')}>
      {highlight && (
        <span className="sr-only">
          <T mn="Нөхөх ур чадвар: " en="Fills a gap: " />
        </span>
      )}
      <T v={skillLabel(skill)} />
    </span>
  );
}

// ---------- Common region ----------
export function Panel({
  title,
  eyebrow,
  actions,
  children,
  className,
  bodyClassName,
  as: As = 'section',
  id,
  tone = 'paper',
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: 'section' | 'div' | 'article' | 'aside';
  id?: string;
  tone?: 'paper' | 'dark' | 'white';
}) {
  const toneCls = tone === 'dark' ? 'on-dark bg-charcoal text-on-dark border-line-strong' : tone === 'white' ? 'bg-white border-line' : 'bg-paper border-line';
  return (
    <As id={id} className={cx('rounded-lg border', toneCls, className)} aria-labelledby={title && id ? `${id}-title` : undefined}>
      {(title || actions || eyebrow) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            {title && (
              <h2 id={id ? `${id}-title` : undefined} className="h-card">
                {title}
              </h2>
            )}
            {eyebrow && <p className={cx('mt-0.5 text-xs', tone === 'dark' ? 'text-on-dark-muted' : 'text-muted')}>{eyebrow}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-5 sm:p-6', bodyClassName)}>{children}</div>
    </As>
  );
}

// ---------- Editorial section heading ----------
export function SectionHeading({ eyebrow, title, lede, align = 'left', dark = false, id }: { index?: string; eyebrow: ReactNode; title: ReactNode; lede?: ReactNode; align?: 'left' | 'split'; dark?: boolean; id?: string }) {
  return (
    <div className={cx('grid gap-4', align === 'split' && 'lg:grid-cols-12 lg:items-end lg:gap-8')}>
      <div className={cx(align === 'split' && 'lg:col-span-7')}>
        <p className={cx('eyebrow flex items-center gap-3', dark ? 'text-on-dark-muted' : 'text-muted')}>
          {eyebrow}
        </p>
        <h2 id={id} className="h-section mt-2">
          {title}
        </h2>
      </div>
      {lede && <p className={cx('max-w-xl text-[1.0625rem] leading-7', dark ? 'text-on-dark-muted' : 'text-muted', align === 'split' && 'lg:col-span-5')}>{lede}</p>}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line-strong bg-cream px-6 py-10 text-center">
      {icon && <div className="mb-3 text-muted [&_svg]:size-7">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Metric({ label, value, sub, tone = 'default' }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'default' | 'accent' | 'muted' }) {
  return (
    <div className="min-w-0">
      <p className="text-[0.8125rem] font-medium text-muted">{label}</p>
      <p className={cx('mt-1 text-[1.75rem] leading-none font-bold tracking-[-0.03em] tabular-nums', tone === 'accent' && 'text-orange-ink', tone === 'muted' && 'text-muted')}>{typeof value === 'number' || typeof value === 'string' ? <Num value={value} /> : value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label, tone = 'charcoal', className }: { value: number; max?: number; label: string; tone?: 'charcoal' | 'cobalt' | 'orange' | 'success'; className?: string }) {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
  const bar = { charcoal: 'bg-charcoal', cobalt: 'bg-charcoal', orange: 'bg-orange', success: 'bg-success' }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={cx('h-1.5 w-full overflow-hidden rounded-full bg-cream-deep', className)}>
      {/* transform (not width) so the bar animates on the compositor */}
      <div className={cx('h-full w-full origin-left transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]', bar)} style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: ReactNode }) {
  if (!message) return null;
  return (
    <p id={id} className="field-error mt-1.5">
      {message}
    </p>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="rounded-xs border border-line-strong bg-paper px-1.5 py-0.5 font-mono text-xs">{children}</span>;
}
