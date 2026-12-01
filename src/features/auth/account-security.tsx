'use client';

// Account security and data rights: TOTP two-step verification (required for staff in hosted mode),
// data export, self-service deletion (or a reviewed request during/after the event), data requests.
import { Download, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { StatusTag } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';
import { useRun } from '@/features/ops/kit';

async function post(op: string, data: unknown): Promise<{ ok: boolean; message: L; secret?: string; uri?: string; queued?: boolean }> {
  try {
    const res = await fetch(`/api/auth/${op}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const body = await res.json();
    return { ...body, ok: res.ok && body.ok !== false, message: body.message ?? l('Алдаа гарлаа.', 'Something went wrong.') };
  } catch {
    return { ok: false, message: l('Сервертэй холбогдож чадсангүй.', 'Could not reach the server.') };
  }
}

export function TotpCodeForm({ op, onDone, label }: { op: 'mfa-verify' | 'mfa-enable'; onDone: () => void; label: string }) {
  const { t } = useLang();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const r = await post(op, { code: String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '') });
      setBusy(false);
      notify(r.message, r.ok ? 'success' : 'error');
      if (r.ok) onDone();
    }}>
      <label className="block text-sm"><span className="field-label text-sm">{label}</span>
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="input mt-1 w-40 font-mono text-lg tracking-[0.3em]" />
      </label>
      <button className="btn btn-primary" disabled={busy} data-busy={busy || undefined}>{t('Баталгаажуулах', 'Verify')}</button>
    </form>
  );
}

export function AccountSecurity() {
  const { t } = useLang();
  const { user, refresh } = useDemo();
  const { notify } = useToast();
  const run = useRun();
  const router = useRouter();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!user) return null;
  const mfa = user.mfa;
  return (
    <div className="space-y-8">
      <section id="security" className="space-y-3 border-t border-line pt-6" aria-labelledby="sec-h">
        <h2 id="sec-h" className="flex flex-wrap items-center gap-2 text-lg font-bold"><ShieldCheck className="size-5 text-orange-ink" aria-hidden /> {t('Хоёр алхамт баталгаажуулалт', 'Two-step verification')}
          <StatusTag tone={mfa?.enabled ? 'success' : 'neutral'}>{mfa?.enabled ? t('Идэвхтэй', 'On') : t('Унтраалттай', 'Off')}</StatusTag>
        </h2>
        <p className="text-sm text-muted">{t('Зохион байгуулагч, шүүгч, crew-ийн эрх нээгдэхэд баталгаажуулах аппын (Google Authenticator, 1Password г.м.) 6 оронтой код шаардлагатай.', 'Staff access (organizer, judge, crew) needs a 6-digit code from an authenticator app (Google Authenticator, 1Password, …).')}</p>
        {mfa?.enabled && !mfa.passed && <TotpCodeForm op="mfa-verify" label={t('Энэ сешнд код оруулах', 'Enter a code for this session')} onDone={() => void refresh()} />}
        {!mfa?.enabled && !setup && (
          <button type="button" className="btn btn-outline" onClick={async () => {
            const r = await post('mfa-setup', {});
            if (!r.ok || !r.uri || !r.secret) return notify(r.message, 'error');
            setSetup({ secret: r.secret, qr: await QRCode.toDataURL(r.uri, { margin: 1, width: 192 }) });
          }}><KeyRound className="size-4" aria-hidden /> {t('Тохируулах', 'Set up')}</button>
        )}
        {setup && (
          <div className="anim-rise grid gap-4 rounded-md border border-line-strong bg-white p-4 sm:grid-cols-[auto_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt={t('Баталгаажуулах аппад уншуулах QR', 'QR code for your authenticator app')} width={192} height={192} className="rounded-sm border border-line" />
            <div className="space-y-3">
              <p className="text-sm">{t('Аппаараа QR-ийг уншуулна, эсвэл энэ түлхүүрийг гараар оруулна:', 'Scan the QR with your app, or enter this key manually:')}</p>
              <p className="break-all rounded-sm bg-cream p-2 font-mono text-sm font-bold">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</p>
              <TotpCodeForm op="mfa-enable" label={t('Апп дээрх код', 'Code from the app')} onDone={() => { setSetup(null); void refresh(); }} />
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-line pt-6" aria-labelledby="data-h">
        <h2 id="data-h" className="text-lg font-bold">{t('Миний мэдээлэл', 'My data')}</h2>
        <p className="text-sm text-muted">{t('Хадгалагдсан бүх мэдээллээ татаж авах, засуулах, зөвшөөрлөө цуцлах эсвэл бүртгэлээ устгах боломжтой.', 'Download everything stored about you, ask for a correction, withdraw consent or delete your account.')}</p>
        <a href="/api/auth/export" className="btn btn-outline"><Download className="size-4" aria-hidden /> {t('Мэдээллээ татах (JSON)', 'Download my data (JSON)')}</a>
        <form className="grid gap-2 sm:grid-cols-[180px_1fr_auto]" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          const v = new FormData(f);
          const out = await run('submitDataRequest', { kind: String(v.get('kind')), detail: String(v.get('detail')) });
          if (out.ok) f.reset();
        }}>
          <select name="kind" className="input" aria-label={t('Хүсэлтийн төрөл', 'Request type')}>
            <option value="correction">{t('Засвар', 'Correction')}</option>
            <option value="access">{t('Хандах', 'Access')}</option>
            <option value="withdrawal">{t('Зөвшөөрөл цуцлах', 'Withdraw consent')}</option>
          </select>
          <input name="detail" className="input" required minLength={5} maxLength={1000} aria-label={t('Дэлгэрэнгүй', 'Details')} placeholder={t('Юуг, яагаад', 'What and why')} />
          <button className="btn btn-outline">{t('Илгээх', 'Send')}</button>
        </form>
        {!confirmDelete ? (
          <button type="button" className="btn btn-ghost text-danger" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" aria-hidden /> {t('Бүртгэл устгах', 'Delete account')}</button>
        ) : (
          <form className="anim-rise space-y-2 rounded-md border border-danger/40 bg-danger-soft p-4" onSubmit={async (e) => {
            e.preventDefault();
            const r = await post('delete', { password: String(new FormData(e.currentTarget).get('password')), confirm: 'DELETE' });
            notify(r.message, r.ok ? 'success' : 'error');
            if (r.ok && !r.queued) { await refresh(); router.replace('/'); }
            if (r.ok) setConfirmDelete(false);
          }}>
            <p className="text-sm font-semibold text-danger">{t('Бүртгэл, бүртгэлийн мэдээлэл, хязгаарлагдсан мэдээлэл устгагдана. Эвентийн үеэр/дараа үр дүн хамгаалахын тулд хүсэлтийг зохион байгуулагч хянана.', 'Your account, registration and restricted data are deleted. During or after the event an organizer reviews the request to protect results.')}</p>
            <label className="block text-sm"><span className="field-label text-sm">{t('Нууц үгээр баталгаажуулах', 'Confirm with your password')}</span><input name="password" type="password" autoComplete="current-password" required className="input mt-1" /></label>
            <div className="flex gap-2"><button className="btn btn-danger">{t('Бүрмөсөн устгах', 'Delete permanently')}</button><button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>{t('Болих', 'Cancel')}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
