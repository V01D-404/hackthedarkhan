'use client';

// Live mode: real, private evidence upload (PNG / JPG / WEBP / PDF). The server checks type by content,
// size, team membership and the deadline; files are only readable by the team, assigned judges and organizers.
import { FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useDemo } from '@/lib/demo/store';
import type { Project } from '@/lib/demo/types';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

export function EvidenceUpload({ files, disabled }: { files: NonNullable<Project['privateFiles']>; disabled?: boolean }) {
  const { refresh } = useDemo();
  const { notify } = useToast();
  const { t } = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const body = new FormData();
      body.set('file', file);
      const res = await fetch('/api/uploads', { method: 'POST', body, credentials: 'same-origin' });
      const data = await res.json();
      notify(data.message ?? l('Алдаа гарлаа.', 'Something went wrong.'), res.ok ? 'success' : 'error');
      if (res.ok) await refresh();
    } catch {
      notify(l('Сервертэй холбогдож чадсангүй.', 'Could not reach the server.'), 'error');
    }
    setBusy(false);
    if (input.current) input.current.value = '';
  };

  return (
    <div>
      <p className="field-label">{t('Нотлох файл', 'Evidence files')}</p>
      <p id="upload-hint" className="field-hint mt-0.5">
        {t('PNG, JPG, WEBP, PDF · 4 MB хүртэл · эхлээд ноорогоо хадгална. Зөвхөн баг, томилогдсон шүүгч, зохион байгуулагч харна.', 'PNG, JPG, WEBP, PDF · up to 4 MB · save a draft first. Visible only to your team, assigned judges and organizers.')}
      </p>
      <label className="btn btn-outline mt-2 cursor-pointer" data-busy={busy || undefined} aria-disabled={disabled || busy ? 'true' : undefined}>
        <Upload className="size-4" aria-hidden /> {t('Файл сонгох', 'Choose file')}
        <input ref={input} type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,application/pdf" aria-describedby="upload-hint" disabled={disabled || busy} onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
      </label>
      {files.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id} className="anim-rise inline-flex items-center gap-1.5 rounded-sm border border-line bg-white px-2 py-1 text-sm">
              <FileText className="size-3.5 text-muted" aria-hidden />  {f.safetyStatus === 'cleared' ? <a className="link-underline" href={`/api/uploads/${f.id}`}>{f.name}</a> : <span>{f.name} · {f.safetyStatus === 'rejected' ? t('Татгалзсан', 'Blocked') : t('Шалгаж байна', 'In quarantine')}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
