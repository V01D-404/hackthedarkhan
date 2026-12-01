'use client';

// Shared building blocks for live operational screens: a role-scoped data hook (GET /api/ops/{scope}),
// an action runner that refreshes it, and compact, accessible form/table pieces. Live mode only.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cx } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { A } from '@/lib/demo/actions';
import { useLang } from '@/lib/i18n/lang';

export type Scope = 'public' | 'me' | 'judge' | 'crew' | 'organizer';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function useOps<T = any>(scope: Scope, poll = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/ops/${scope}`, { cache: 'no-store', credentials: 'same-origin' });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.code ?? String(res.status));
      setData(body.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'error');
    }
  }, [scope]);
  useEffect(() => {
    // Initial fetch from an external system; the state update happens in the async callback.
    const first = setTimeout(() => void load(), 0);
    if (!poll) return () => clearTimeout(first);
    const id = setInterval(() => document.visibilityState === 'visible' && void load(), poll);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load, poll]);
  return { data, error, reload: load };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Run a live server action by name, show its bilingual message, then refresh the given loader. */
export function useRun(reload?: () => Promise<void>) {
  const { act } = useToast();
  return useCallback(
    async (type: string, payload: Record<string, unknown> = {}) => {
      const out = await act(A.live(type, payload));
      if (reload) await reload();
      return out;
    },
    [act, reload],
  );
}

export function OpsState({ error, loading, children }: { error: string | null; loading: boolean; children: ReactNode }) {
  const { t } = useLang();
  if (error) return <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-4 text-sm font-semibold text-danger">{t('Өгөгдөл ачаалж чадсангүй. Зохиомол өгөгдөл харуулахгүй.', 'Could not load data. No placeholder data is shown.')} ({error})</p>;
  if (loading) return <div aria-busy="true" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-md" />)}</div>;
  return <>{children}</>;
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cx('block text-sm', className)}>
      <span className="field-label text-sm">{label}</span>
      <span className="mt-1 block">{children}</span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({ label, checked, onChange, sub }: { label: string; checked: boolean; onChange: (v: boolean) => void; sub?: string }) {
  return (
    <label className="choice">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-semibold">{label}</span>{sub && <span className="mt-0.5 block text-xs text-muted">{sub}</span>}</span>
    </label>
  );
}

export function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="rounded-md border border-dashed border-line-strong p-4 text-sm text-muted">{empty}</p>;
  return (
    <div className="scroll-region overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-cream text-xs text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line bg-paper">
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-2.5 align-top">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export const mnt = (n: number) => `${new Intl.NumberFormat('en-US').format(n)}₮`;

/** Read a <form> into a plain object; numbers for inputs marked data-num, booleans for checkboxes. */
export function formValues(form: HTMLFormElement) {
  const out: Record<string, unknown> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.dataset.num !== undefined) out[el.name] = Number(el.value || 0);
    else if (el.dataset.nullable !== undefined) out[el.name] = el.value || null;
    else out[el.name] = el.value;
  }
  return out;
}

export function Tabs<T extends string>({ tabs, current, onChange, label }: { tabs: { id: T; label: string; badge?: number }[]; current: T; onChange: (t: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="scroll-region -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {tabs.map((tab) => (
        <button key={tab.id} role="tab" type="button" aria-selected={current === tab.id} onClick={() => onChange(tab.id)}
          className={cx('relative min-h-11 shrink-0 px-3 text-sm font-medium whitespace-nowrap transition-colors', current === tab.id ? 'text-charcoal' : 'text-muted hover:text-charcoal')}>
          {tab.label}
          {!!tab.badge && <span className="ml-1.5 rounded-full bg-orange px-1.5 py-0.5 text-[11px] font-semibold text-charcoal tabular-nums">{tab.badge}</span>}
          <span aria-hidden className={cx('absolute inset-x-3 bottom-0 h-0.5 origin-left rounded-full bg-orange transition-transform duration-300', current === tab.id ? 'scale-x-100' : 'scale-x-0')} />
        </button>
      ))}
    </div>
  );
}
