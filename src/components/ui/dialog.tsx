'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useLang } from '@/lib/i18n/lang';
import { Button } from './primitives';

/** Accessible confirm dialog built on native <dialog> (focus trap + Esc handled by the browser). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onClose,
  confirmDisabled,
}: {
  open: boolean;
  title: ReactNode;
  children: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: ReactNode;
  tone?: 'danger' | 'primary' | 'dark';
  onConfirm: () => void;
  onClose: () => void;
  confirmDisabled?: boolean;
}) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onClose}
      className="m-auto w-[min(92vw,32rem)] rounded-lg border border-line-strong bg-paper p-0 text-charcoal shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <h2 id={titleId} className="text-lg leading-6 font-bold">
          {title}
        </h2>
        <button type="button" onClick={onClose} className="-m-2 grid size-10 place-items-center rounded text-muted hover:text-charcoal" aria-label={t('Хаах', 'Close')}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="space-y-3 px-5 py-4 text-[0.9375rem] leading-6">{children}</div>
      <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose}>
          {cancelLabel ?? t('Болих', 'Cancel')}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : tone === 'dark' ? 'dark' : 'primary'}
          disabled={confirmDisabled}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
