'use client';

// Account screens (live mode only): sign in, sign up, check-your-inbox, verify email, password recovery, account.
// Accounts are open to everyone and activated by a link sent to the address; Google Sign-In is offered
// when the server has it configured. Applying to the hackathon is a separate step inside the platform.
import { ArrowRight, CircleAlert, KeyRound, LoaderCircle, LogOut, MailCheck, MailWarning, RotateCw, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import { safeReturnPath } from '@/lib/safe-return';
import { PortalLink as Link, navigatePortal } from '@/components/layout/portal-link';
import { PORTALS_ENABLED, PORTALS, roleHome } from '@/lib/portals';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Container } from '@/components/public/sections';
import { StatusTag } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';
import { AccountSecurity, TotpCodeForm } from './account-security';

type Reply = { ok: boolean; message: L; code?: string; delivery?: 'email' | 'none'; cooldown?: number; redirect?: string; mfa?: 'required' };

async function post(op: string, data: unknown): Promise<Reply> {
  try {
    const res = await fetch(`/api/auth/${op}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const body = await res.json();
    return { ...body, ok: res.ok && body.ok !== false, message: body.message ?? l('Алдаа гарлаа.', 'Something went wrong.') };
  } catch {
    return { ok: false, message: l('Сервертэй холбогдож чадсангүй.', 'Could not reach the server.') };
  }
}

const LIFECYCLE_LABEL: Record<string, L> = {
  CONCEPT: l('Концепц', 'Concept'),
  INTERNAL_TESTING: l('Дотоод туршилт', 'Internal testing'),
  REGISTRATION_OPEN: l('Бүртгэл нээлттэй', 'Registration open'),
  REGISTRATION_CLOSED: l('Бүртгэл хаагдсан', 'Registration closed'),
  EVENT_LIVE: l('Эвент явагдаж байна', 'Event live'),
  EVENT_COMPLETED: l('Эвент дууссан', 'Event completed'),
};
export const lifecycleLabel = (v: string | undefined): L => (v && LIFECYCLE_LABEL[v]) || l('—', '—');

function Shell({ eyebrow, title, children, aside }: { eyebrow: ReactNode; title: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-b border-line">
      <Container className="grid items-center gap-8 py-10 lg:grid-cols-[minmax(0,27rem)_1fr] lg:gap-14 lg:py-16">
        <div className="rounded-xl border-2 border-charcoal bg-paper p-5 shadow-[5px_5px_0_var(--color-charcoal)] sm:p-8">
          <p className="text-sm font-bold text-cobalt">{eyebrow}</p>
          <h1 className="mt-2 font-display text-5xl leading-none font-black">{title}</h1>
          {aside && <div className="mt-3 leading-relaxed text-muted">{aside}</div>}
          <div className="mt-6">{children}</div>
        </div>
        <IntroPanel />
      </Container>
    </section>
  );
}

function IntroPanel() {
  const video = useRef<HTMLVideoElement>(null);
  const userChoice = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    function sync() {
      if (userChoice.current) return;
      const element = video.current;
      if (!element) return;
      if (motion.matches && connection?.saveData !== true) void element.play().catch(() => undefined);
      else element.pause();
    }
    sync();
    motion.addEventListener('change', sync);
    connection?.addEventListener('change', sync);
    return () => {
      motion.removeEventListener('change', sync);
      connection?.removeEventListener('change', sync);
    };
  }, []);

  return (
    <figure className="relative overflow-hidden rounded-xl border-2 border-charcoal bg-charcoal">
      <div className="relative aspect-video">
        {failed ? (
          <Image src="/media/htd-intro-poster.webp" alt="Hack the Darkhan-ийн танилцуулгын дүрс" fill sizes="(min-width: 1024px) 52vw, 100vw" className="object-contain" />
        ) : (
          <video ref={video} src="/media/htd-intro.mp4" poster="/media/htd-intro-poster.webp" muted playsInline loop preload="none"
            onError={() => setFailed(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            aria-label="Hack the Darkhan-ийн танилцуулга" className="absolute inset-0 size-full object-contain" />
        )}
      </div>
      <figcaption className="flex min-h-14 items-center justify-between gap-3 border-t border-charcoal-3 px-4 text-paper">
        <span className="text-sm font-semibold">Hack the Darkhan · Танилцуулга</span>
        {!failed && <button type="button" className="btn btn-primary btn-sm" onClick={() => {
          const element = video.current;
          if (!element) return;
          userChoice.current = true;
          if (element.paused) void element.play().catch(() => undefined);
          else element.pause();
        }}>{playing ? 'Түр зогсоох' : 'Тоглуулах'}</button>}
      </figcaption>
    </figure>
  );
}

function Field({ id, label, hint, ...rest }: { id: string; label: ReactNode; hint?: ReactNode } & React.ComponentProps<'input'>) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input id={id} name={id} className="input mt-1.5" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="field-hint mt-1">
          {hint}
        </p>
      )}
    </div>
  );
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<L | null>(null);
  const run = async (fn: () => Promise<Reply>, onOk?: (r: Reply) => void, onFail?: (r: Reply) => boolean | void) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.ok) onOk?.(r);
    else if (!onFail?.(r)) setError(r.message);
    return r.ok;
  };
  return { busy, error, run, setError };
}

function ErrorNote({ error }: { error: L | null }) {
  const { t } = useLang();
  return (
    <div aria-live="assertive">
      {error && (
        <p role="alert" className="anim-shake rounded-sm border border-danger/40 bg-danger-soft p-3 text-sm font-semibold text-danger">
          {t(error)}
        </p>
      )}
    </div>
  );
}

const portalLoginDefault = () => typeof window !== 'undefined' && PORTALS_ENABLED &&
  window.location.hostname === PORTALS.auth.host && !new URLSearchParams(window.location.search).has('next');
const nextPath = (roles: readonly string[] = []) => {
  if (typeof window === 'undefined') return '/demo';
  if (portalLoginDefault()) return roleHome(roles);
  return safeReturnPath(new URLSearchParams(window.location.search).get('next'));
};

/** Counts down from `start` seconds; `arm(n)` restarts it. */
function useCooldown(start = 0) {
  const [left, setLeft] = useState(start);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [left]);
  return { left, arm: setLeft };
}

function Divider() {
  const { t } = useLang();
  return (
    <div className="flex items-center gap-3" role="separator">
      <span className="h-px flex-1 bg-line-strong" />
      <span className="eyebrow text-muted">{t('эсвэл', 'or')}</span>
      <span className="h-px flex-1 bg-line-strong" />
    </div>
  );
}

/** Google Sign-In: a plain link into the server-side redirect flow (no third-party script on the page). */
function GoogleButton() {
  const { t } = useLang();
  const { extra } = useDemo();
  const [href, setHref] = useState('/api/auth/google');
  useEffect(() => {
    const next = portalLoginDefault() ? '/login' : nextPath();
    const id = window.setTimeout(() => setHref(`/api/auth/google?next=${encodeURIComponent(next)}`), 0);
    return () => window.clearTimeout(id);
  }, []);
  if (!extra?.auth.google) return null;
  return (
    <>
      <a href={href} className="btn btn-outline btn-lg w-full">
        <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {t('Google-ээр үргэлжлүүлэх', 'Continue with Google')}
      </a>
      <Divider />
    </>
  );
}

/** After sign-up (or a refused sign-in): where the link went, a resend button with a cooldown, a way back. */
function CheckInbox({ email, delivery, initialCooldown = 60, onBack }: { email: string; delivery: 'email' | 'none'; initialCooldown?: number; onBack?: () => void }) {
  const { t } = useLang();
  const { left, arm } = useCooldown(initialCooldown);
  const [note, setNote] = useState<{ ok: boolean; text: L } | null>(null);
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    const r = await post('resend', { email });
    setBusy(false);
    setNote({ ok: r.ok, text: r.message });
    if (r.ok || r.code === 'cooldown') arm(r.cooldown ?? 60);
  };
  const gmail = /@(gmail|googlemail)\.com$/i.test(email);
  return (
    <div role="status" className="anim-rise space-y-5">
      <span className="grid size-14 place-items-center border-2 border-charcoal bg-orange text-charcoal">
        <MailCheck className="size-7" aria-hidden />
      </span>
      <div>
        <p className="font-display text-3xl leading-none font-extrabold uppercase">{t('Имэйлээ шалгана уу', 'Check your inbox')}</p>
        <p className="mt-3 leading-7">
          {t('Баталгаажуулах холбоосыг дараах хаяг руу илгээлээ:', 'We sent a verification link to:')} <strong className="break-all">{email}</strong>
        </p>
        <p className="mt-1 text-sm leading-6 text-muted">{t('Холбоос 24 цаг хүчинтэй. Spam хавтсаа бас шалгаарай.', 'The link is valid for 24 hours. Check your spam folder too.')}</p>
      </div>
      {delivery === 'none' && (
        <p className="flex gap-3 border border-dashed border-warning bg-warning-soft p-3 text-sm leading-6 font-semibold text-warning">
          <MailWarning className="mt-0.5 size-5 shrink-0" aria-hidden />
          {t('Энэ сервер дээр имэйл илгээх тохиргоо хийгдээгүй тул захидал хүргэгдээгүй. Администратор тохируулах хүртэл холбоос зөвхөн серверийн outbox-д хадгалагдана.', 'Email delivery is not configured on this server, so nothing was delivered. Until an administrator sets it up, the link exists only in the server outbox.')}
        </p>
      )}
      {gmail && (
        <a href="https://mail.google.com/mail/u/0/#inbox" target="_blank" rel="noreferrer" className="btn btn-dark btn-lg w-full">
          {t('Gmail нээх', 'Open Gmail')} <ArrowRight className="size-5" aria-hidden />
        </a>
      )}
      <button type="button" className="btn btn-outline w-full tabular-nums" disabled={busy || left > 0} data-busy={busy || undefined} onClick={resend}>
        <RotateCw className="size-4" aria-hidden />
        {left > 0 ? t(`Дахин илгээх · ${left} сек`, `Resend in ${left}s`) : t('Холбоос дахин илгээх', 'Resend link')}
      </button>
      <div aria-live="polite">{note && <p className={note.ok ? 'text-sm font-semibold text-success' : 'text-sm font-semibold text-danger'}>{t(note.text)}</p>}</div>
      <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
        {onBack && (
          <button type="button" className="link-underline" onClick={onBack}>
            {t('Өөр имэйл ашиглах', 'Use a different email')}
          </button>
        )}
        <Link className="link-underline" href="/login">
          {t('Нэвтрэх', 'Sign in')}
        </Link>
      </p>
    </div>
  );
}

const GOOGLE_ERRORS: Record<string, L> = {
  google_unavailable: l('Google нэвтрэлт энэ сервер дээр тохируулагдаагүй байна.', 'Google Sign-In is not configured on this server.'),
  google_cancelled: l('Google нэвтрэлт цуцлагдлаа.', 'Google sign-in was cancelled.'),
  google_state: l('Google нэвтрэлтийн хугацаа дууссан. Дахин оролдоно уу.', 'The Google sign-in expired. Please try again.'),
  google_unverified: l('Таны Google хаяг баталгаажаагүй байна.', 'Your Google address is not verified.'),
  google_disabled: l('Энэ бүртгэл идэвхгүй болсон байна.', 'This account has been disabled.'),
};
const googleError = (code: string | null): L | null => (code?.startsWith('google_') ? (GOOGLE_ERRORS[code] ?? l('Google-ээр нэвтэрч чадсангүй. Дахин оролдоно уу.', 'Google sign-in failed. Please try again.')) : null);

export function LoginForm() {
  const { t } = useLang();
  const { refresh, user, hydrated } = useDemo();
  const router = useRouter();
  const { busy, error, run, setError } = useSubmit();
  const [unverified, setUnverified] = useState<string | null>(null);
  const [mfaStep, setMfaStep] = useState(false);
  useEffect(() => {
    if (hydrated && user && !mfaStep) navigatePortal(router, nextPath(user.roles));
  }, [hydrated, user, router, mfaStep]);
  useEffect(() => {
    const e = googleError(new URLSearchParams(window.location.search).get('error'));
    if (!e) return;
    const id = window.setTimeout(() => setError(e), 0);
    return () => window.clearTimeout(id);
  }, [setError]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    void run(
      () => post('login', { email, password: f.get('password') }),
      async (r) => {
        if (r.mfa === 'required') {
          setMfaStep(true);
          await refresh();
          return;
        }
        await refresh();
        if (!portalLoginDefault()) navigatePortal(router, nextPath());
      },
      (r) => {
        if (r.code !== 'unverified') return false;
        setUnverified(email);
        return true;
      },
    );
  };
  return (
    <Shell eyebrow={t('Платформ', 'Platform')} title={t('Нэвтрэх.', 'Sign in.')} aside={t('Баг, тасалбар, бүтээлээ нэг дороос удирдаарай.', 'Application, team, ticket and submission — one account.')}>
      {mfaStep ? (
        <div className="space-y-4">
          <p className="text-sm">{t('Хоёр алхамт баталгаажуулалт идэвхтэй. Апп дээрх 6 оронтой кодоо оруулна уу.', 'Two-step verification is on. Enter the 6-digit code from your app.')}</p>
          <TotpCodeForm op="mfa-verify" label={t('Баталгаажуулах код', 'Verification code')} onDone={async () => { await refresh(); setMfaStep(false); if (!portalLoginDefault()) navigatePortal(router, nextPath()); }} />
          <button type="button" className="link-underline text-sm" onClick={() => navigatePortal(router, nextPath())}>{t('Ажилтны эрхгүйгээр үргэлжлүүлэх', 'Continue without staff access')}</button>
        </div>
      ) : unverified ? (
        <CheckInbox email={unverified} delivery="email" initialCooldown={0} onBack={() => setUnverified(null)} />
      ) : (
        <div className="space-y-4">
          <GoogleButton />
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Field id="email" type="email" autoComplete="email" required label={t('Имэйл', 'Email')} />
            <Field id="password" type="password" autoComplete="current-password" required label={t('Нууц үг', 'Password')} />
            <ErrorNote error={error} />
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy} data-busy={busy || undefined}>
              {t('Нэвтрэх', 'Sign in')} <ArrowRight className="size-5" aria-hidden />
            </button>
            <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
              <Link className="link-underline" href="/forgot">
                {t('Нууц үгээ мартсан?', 'Forgot password?')}
              </Link>
              <Link className="link-underline" href="/register">
                {t('Бүртгэл үүсгэх', 'Create account')}
              </Link>
            </div>
          </form>
        </div>
      )}
    </Shell>
  );
}

export function RegisterForm() {
  const { t, lang } = useLang();
  const { user, hydrated, extra } = useDemo();
  const router = useRouter();
  const { busy, error, run } = useSubmit();
  const [sent, setSent] = useState<{ email: string; delivery: 'email' | 'none'; cooldown: number } | null>(null);
  const inviteOnly = !extra?.signupOpen;
  useEffect(() => {
    if (hydrated && user) navigatePortal(router, nextPath(user.roles));
  }, [hydrated, user, router]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    void run(
      () => post('register', { email, password: f.get('password'), displayName: f.get('displayName'), locale: lang, ...(inviteOnly ? { inviteCode: String(f.get('inviteCode') ?? '').trim().toUpperCase() } : {}) }),
      (r) => setSent({ email, delivery: r.delivery ?? 'email', cooldown: r.cooldown ?? 60 }),
    );
  };
  return (
    <Shell eyebrow={t('Платформ', 'Platform')} title={t('Бүртгэл.', 'Join.')} aside={t('Имэйлээ баталгаажуулаад бүртгэлээ ашиглана. Хакатонд оролцох бүртгэл тусдаа нээгдэнэ.', 'Name, email, password — then confirm your email. Applying to the hackathon is a separate step inside the platform.')}>
      {sent ? (
        <CheckInbox email={sent.email} delivery={sent.delivery} initialCooldown={sent.cooldown} onBack={() => setSent(null)} />
      ) : (
        <div className="space-y-4">
          {inviteOnly ? (
            <p role="status" className="rounded-md border border-charcoal bg-paper p-3 text-sm">{t('Нийтийн бүртгэл одоогоор хаалттай. Хаалттай туршилтын урилга авсан бол имэйлээ болон кодоо оруулна уу.', 'Public sign-up is closed. If you received a private testing invitation, enter your email and code.')} <Link href="/login" className="link-underline font-semibold">{t('Нэвтрэх', 'Sign in')}</Link></p>
          ) : <GoogleButton />}
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {inviteOnly && <Field id="inviteCode" required autoComplete="off" maxLength={20} label={t('Урилгын код', 'Invitation code')} hint={t('Жишээ: ABCD-EFGH-JKLM. Зөвхөн урилга ирсэн имэйлд ажиллана.', 'e.g. ABCD-EFGH-JKLM. Works only for the invited address.')} />}
            <Field id="displayName" autoComplete="name" required minLength={2} maxLength={40} label={t('Нэр', 'Name')} hint={t('Баг, тасалбар дээр харагдана.', 'Shown on your team and ticket.')} />
            <Field id="email" type="email" autoComplete="email" required label={t('Имэйл', 'Email')} />
            <Field id="password" type="password" autoComplete="new-password" required minLength={10} label={t('Нууц үг', 'Password')} hint={t('10-аас доошгүй тэмдэгт.', 'At least 10 characters.')} />
            <ErrorNote error={error} />
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy} data-busy={busy || undefined}>
              {t('Бүртгэл үүсгэх', 'Create account')} <ArrowRight className="size-5" aria-hidden />
            </button>
            <p className="text-sm">
              <Link className="link-underline font-semibold" href="/login">
                {t('Бүртгэлтэй юу? Нэвтрэх', 'Have an account? Sign in')}
              </Link>
            </p>
          </form>
        </div>
      )}
    </Shell>
  );
}

const tokenFromUrl = () => (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('token') ?? '');

type VerifyState = { kind: 'working' } | { kind: 'done'; message: L; to: string } | { kind: 'expired' | 'used' | 'invalid' | 'failed'; message: L } | { kind: 'resent'; message: L };

/** Opened from the email link: confirms the address right away, signs the person in and moves on to the dashboard. */
export function VerifyView() {
  const { t } = useLang();
  const { refresh } = useDemo();
  const router = useRouter();
  const [state, setState] = useState<VerifyState>({ kind: 'working' });
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const verify = useCallback(async () => {
    const token = tokenFromUrl();
    if (!token) return setState({ kind: 'invalid', message: l('Холбоос дутуу байна. Имэйл дэх товчийг дахин дарна уу.', 'The link is incomplete. Use the button in the email again.') });
    setState({ kind: 'working' });
    const r = await post('verify', { token });
    if (r.ok) {
      setState({ kind: 'done', message: r.message, to: r.redirect ?? '/demo' });
      await refresh();
      window.setTimeout(() => navigatePortal(router, r.redirect ?? '/demo'), 1400);
    } else setState({ kind: r.code === 'expired_token' ? 'expired' : r.code === 'used_token' ? 'used' : r.code === 'bad_token' || r.code === 'validation' ? 'invalid' : 'failed', message: r.message });
  }, [refresh, router]);

  useEffect(() => {
    if (started.current) return; // the token is single-use: never send it twice
    started.current = true;
    const id = window.setTimeout(() => void verify(), 0);
    return () => window.clearTimeout(id);
  }, [verify]);

  const resend = async () => {
    setBusy(true);
    const r = await post('resend', { token: tokenFromUrl() });
    setBusy(false);
    setState(r.ok ? { kind: 'resent', message: r.message } : { kind: 'expired', message: r.message });
  };

  return (
    <Shell eyebrow={t('Бүртгэл', 'Account')} title={t('Имэйл баталгаажуулах.', 'Verify email.')}>
      <div aria-live="polite" className="min-h-40">
        {state.kind === 'working' && (
          <div role="status" className="space-y-4">
            <LoaderCircle className="size-10 animate-spin text-orange-ink" aria-hidden />
            <p className="text-lg font-bold">{t('Баталгаажуулж байна…', 'Verifying…')}</p>
          </div>
        )}
        {state.kind === 'done' && (
          <div role="status" className="anim-rise space-y-4">
            <span className="grid size-14 place-items-center border-2 border-charcoal bg-orange text-charcoal">
              <ShieldCheck className="size-7" aria-hidden />
            </span>
            <p className="font-display text-3xl leading-none font-extrabold uppercase">{t('Баталгаажлаа', 'Verified')}</p>
            <p className="leading-7">{t(state.message)}</p>
            <Link href={state.to} className="btn btn-primary btn-lg w-full">
              {t('Самбар руу орох', 'Go to dashboard')} <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        )}
        {state.kind === 'resent' && (
          <div role="status" className="anim-rise space-y-4">
            <MailCheck className="size-10 text-success" aria-hidden />
            <p className="text-lg font-bold">{t(state.message)}</p>
            <p className="text-sm leading-6 text-muted">{t('Шинэ захидал дахь товчийг дарна уу. Хуучин холбоос ажиллахгүй.', 'Use the button in the new email. The old link no longer works.')}</p>
          </div>
        )}
        {(state.kind === 'expired' || state.kind === 'used' || state.kind === 'invalid' || state.kind === 'failed') && (
          <div role="alert" className="anim-rise space-y-4">
            <CircleAlert className="size-10 text-danger" aria-hidden />
            <p className="text-lg font-bold">{t(state.message)}</p>
            {state.kind === 'expired' && (
              <button type="button" className="btn btn-primary btn-lg w-full" disabled={busy} data-busy={busy || undefined} onClick={resend}>
                <RotateCw className="size-5" aria-hidden /> {t('Шинэ холбоос илгээх', 'Send a new link')}
              </button>
            )}
            {state.kind === 'failed' && (
              <button type="button" className="btn btn-primary btn-lg w-full" onClick={() => void verify()}>
                <RotateCw className="size-5" aria-hidden /> {t('Дахин оролдох', 'Try again')}
              </button>
            )}
            {state.kind === 'used' && <p className="text-sm leading-6 text-muted">{t('Таны имэйл аль хэдийн баталгаажсан байж магадгүй. Нэвтэрч үзнэ үү.', 'Your email is probably verified already. Try signing in.')}</p>}
            {state.kind === 'invalid' && <p className="text-sm leading-6 text-muted">{t('Нэвтрэх хуудсаас имэйл, нууц үгээ оруулбал шинэ холбоос авах боломжтой.', 'Sign in with your email and password to request a new link.')}</p>}
            <Link href="/login" className="btn btn-outline w-full">
              {t('Нэвтрэх', 'Sign in')}
            </Link>
          </div>
        )}
      </div>
    </Shell>
  );
}

export function ForgotForm() {
  const { t } = useLang();
  const { busy, error, run } = useSubmit();
  const [done, setDone] = useState<L | null>(null);
  return (
    <Shell eyebrow={t('Бүртгэл', 'Account')} title={t('Нууц үг сэргээх.', 'Reset password.')} aside={t('Бүртгэлтэй имэйлээ оруулбал нууц үг шинэчлэх холбоос илгээнэ.', 'Enter your account email and we will send a link to choose a new password.')}>
      {done ? (
        <div role="status" className="anim-rise space-y-4">
          <span className="grid size-14 place-items-center border-2 border-charcoal bg-orange text-charcoal">
            <MailCheck className="size-7" aria-hidden />
          </span>
          <p className="text-lg font-bold">{t(done)}</p>
          <p className="text-sm leading-6 text-muted">{t('Холбоос 1 цаг хүчинтэй.', 'The link is valid for 1 hour.')}</p>
          <Link href="/login" className="btn btn-outline w-full">
            {t('Нэвтрэх', 'Sign in')}
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(
              () => post('forgot', { email: f.get('email') }),
              (r) => setDone(r.message),
            );
          }}
        >
          <Field id="email" type="email" autoComplete="email" required label={t('Имэйл', 'Email')} />
          <ErrorNote error={error} />
          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy} data-busy={busy || undefined}>
            {t('Холбоос илгээх', 'Send link')} <ArrowRight className="size-5" aria-hidden />
          </button>
          <p className="text-sm">
            <Link className="link-underline font-semibold" href="/login">
              {t('Нэвтрэх рүү буцах', 'Back to sign in')}
            </Link>
          </p>
        </form>
      )}
    </Shell>
  );
}

export function ResetForm() {
  const { t } = useLang();
  const { busy, error, run } = useSubmit();
  const [done, setDone] = useState<L | null>(null);
  const [dead, setDead] = useState(false);
  return (
    <Shell eyebrow={t('Бүртгэл', 'Account')} title={t('Шинэ нууц үг.', 'New password.')}>
      {done ? (
        <div role="status" className="anim-rise space-y-4">
          <span className="grid size-14 place-items-center border-2 border-charcoal bg-orange text-charcoal">
            <ShieldCheck className="size-7" aria-hidden />
          </span>
          <p className="text-lg font-bold">{t(done)}</p>
          <Link href="/login" className="btn btn-dark btn-lg w-full">
            {t('Нэвтрэх', 'Sign in')} <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(
              () => post('reset', { token: tokenFromUrl(), password: f.get('password') }),
              (r) => setDone(r.message),
              (r) => {
                if (r.code === 'expired_token' || r.code === 'used_token' || r.code === 'bad_token') setDead(true);
              },
            );
          }}
        >
          <Field id="password" type="password" autoComplete="new-password" required minLength={10} label={t('Шинэ нууц үг', 'New password')} hint={t('10-аас доошгүй тэмдэгт.', 'At least 10 characters.')} />
          <ErrorNote error={error} />
          {dead ? (
            <Link href="/forgot" className="btn btn-primary btn-lg w-full">
              <RotateCw className="size-5" aria-hidden /> {t('Шинэ холбоос авах', 'Request a new link')}
            </Link>
          ) : (
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy} data-busy={busy || undefined}>
              <KeyRound className="size-5" aria-hidden /> {t('Хадгалах', 'Save')}
            </button>
          )}
        </form>
      )}
    </Shell>
  );
}

export async function signOut() {
  await post('logout', {});
}

export function AccountPanel() {
  const { t } = useLang();
  const { user, hydrated, refresh } = useDemo();
  const { notify } = useToast();
  const router = useRouter();
  const profile = useSubmit();
  const pw = useSubmit();
  useEffect(() => {
    if (hydrated && !user) navigatePortal(router, '/login?next=/account');
  }, [hydrated, user, router]);
  if (!user) return <Shell eyebrow={t('Бүртгэл', 'Account')} title="…">{null}</Shell>;
  return (
    <Shell
      eyebrow={t('Бүртгэл', 'Account')}
      title={user.displayName}
      aside={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm">{user.email}</span>
          <StatusTag tone={user.emailVerified ? 'success' : 'pending'}>{user.emailVerified ? t('Баталгаажсан', 'Verified') : t('Баталгаажаагүй', 'Unverified')}</StatusTag>
          {user.roles.map((r) => (
            <StatusTag key={r} tone="neutral">
              {r}
            </StatusTag>
          ))}
        </span>
      }
    >
      <div className="space-y-8">
        {!user.emailVerified && (
          <button
            type="button"
            className="btn btn-cobalt w-full"
            onClick={async () => {
              const r = await post('resend', {});
              notify(r.message, r.ok ? 'success' : 'error');
            }}
          >
            <MailCheck className="size-4" aria-hidden /> {t('Баталгаажуулах холбоос дахин илгээх', 'Resend verification link')}
          </button>
        )}
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void profile.run(
              () => post('profile', { displayName: f.get('displayName') }),
              (r) => {
                notify(r.message, 'success');
                void refresh();
              },
            );
          }}
        >
          <Field id="displayName" defaultValue={user.displayName} required minLength={2} maxLength={40} label={t('Харагдах нэр', 'Display name')} />
          <ErrorNote error={profile.error} />
          <button type="submit" className="btn btn-outline" disabled={profile.busy}>
            {t('Хадгалах', 'Save')}
          </button>
        </form>
        <form
          className="space-y-3 border-t border-line pt-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            void pw.run(
              () => post('password', { current: f.get('current'), next: f.get('next') }),
              (r) => {
                notify(r.message, 'success');
                form.reset();
              },
            );
          }}
        >
          <Field id="current" type="password" autoComplete="current-password" required label={t('Одоогийн нууц үг', 'Current password')} />
          <Field id="next" type="password" autoComplete="new-password" required minLength={10} label={t('Шинэ нууц үг', 'New password')} />
          <ErrorNote error={pw.error} />
          <button type="submit" className="btn btn-outline" disabled={pw.busy}>
            <KeyRound className="size-4" aria-hidden /> {t('Нууц үг солих', 'Change password')}
          </button>
        </form>
        <AccountSecurity />
        <button
          type="button"
          className="btn btn-ghost w-full border-t border-line"
          onClick={async () => {
            await signOut();
            await refresh();
            navigatePortal(router, '/');
          }}
        >
          <LogOut className="size-4" aria-hidden /> {t('Гарах', 'Sign out')}
        </button>
      </div>
    </Shell>
  );
}
