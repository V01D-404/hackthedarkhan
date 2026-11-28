'use client';

import { CheckCircle2, CircleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Action } from '@/lib/demo/actions';
import type { Outcome } from '@/lib/demo/types';
import { useDemo } from '@/lib/demo/store';
import type { Text } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

interface Toast {
  id: number;
  tone: 'success' | 'error' | 'info';
  message: Text;
}

interface ToastValue {
  notify: (message: Text, tone?: Toast['tone']) => void;
  /** Run an action (locally in demo mode, on the server in live mode) and announce its outcome. */
  act: (a: Action) => Promise<Outcome>;
}

const ToastContext = createContext<ToastValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const { dispatch, state, hydrated } = useDemo();
  const tourActive = hydrated && state.tour.active;

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (message: Text, tone: Toast['tone'] = 'info') => {
      if (!message) return;
      const id = ++seq.current;
      // A success resolves earlier errors, so stale error toasts are cleared; at most 2 visible.
      setToasts((t) => [...(tone === 'success' ? t.filter((x) => x.tone !== 'error') : t).slice(-1), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4500);
    },
    [dismiss],
  );
  const act = useCallback<ToastValue['act']>(
    async (a) => {
      const outcome = await dispatch(a);
      if (outcome.message) notify(outcome.message, outcome.ok ? 'success' : 'error');
      return outcome;
    },
    [dispatch, notify],
  );

  const value = useMemo(() => ({ notify, act }), [notify, act]);
  const polite = toasts.filter((t) => t.tone !== 'error');
  const assertive = toasts.filter((t) => t.tone === 'error');

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={`pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-3 sm:items-end sm:p-6 ${tourActive ? "mb-28 md:mb-20" : ""}`}>
        <div aria-live="polite" role="status" className="flex flex-col items-center gap-2 sm:items-end">
          {polite.map((t) => (
            <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
        <div aria-live="assertive" role="alert" className="flex flex-col items-center gap-2 sm:items-end">
          {assertive.map((t) => (
            <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const { t } = useLang();
  const Icon = toast.tone === 'error' ? CircleAlert : CheckCircle2;
  const tone =
    toast.tone === 'error'
      ? 'border-danger bg-paper text-charcoal [&_svg.lead]:text-danger'
      : toast.tone === 'success'
        ? 'border-success bg-paper text-charcoal [&_svg.lead]:text-success'
        : 'border-cobalt bg-paper text-charcoal [&_svg.lead]:text-cobalt';
  return (
    <div className={`anim-rise pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-md border-l-4 border-y border-r border-y-line border-r-line px-4 py-3 shadow-[0_8px_24px_-12px_rgb(23_23_23/0.35)] ${tone}`}>
      <Icon className="lead mt-0.5 size-5 shrink-0" aria-hidden />
      <p className="flex-1 text-sm leading-5 font-medium">{t(toast.message)}</p>
      <button type="button" onClick={onClose} className="-m-2 grid size-9 shrink-0 place-items-center rounded text-muted hover:text-charcoal" aria-label={t('Мэдэгдэл хаах', 'Dismiss notification')}>
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
