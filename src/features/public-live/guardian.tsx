'use client';

// Guardian consent page (opened from the emailed link). Shows the participant's first name, the policy
// version (DRAFT unless approved) and lets the guardian confirm or withdraw. Not a certified e-signature.
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusTag } from '@/components/ui/primitives';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

interface View { participant: string; policyVersion: string; policy: null | { titleMn: string; titleEn: string; bodyMn: string; bodyEn: string; approved: boolean }; confirmed: boolean; verified: boolean; withdrawn: boolean }

export function GuardianPage() {
  const { t, lang } = useLang();
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setToken(new URLSearchParams(window.location.search).get('token') ?? ''), 0);
    return () => clearTimeout(id);
  }, []);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<L | null>(null);
  const [done, setDone] = useState<L | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) return;
    fetch(`/api/guardian?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => { const b = await r.json(); if (r.ok) setView(b.data); else setError(b.message); })
      .catch(() => setError(l('Сервертэй холбогдож чадсангүй.', 'Could not reach the server.')));
  }, [token]);
  const decide = async (form: HTMLFormElement, decision: 'confirm' | 'withdraw') => {
    const f = new FormData(form);
    setBusy(true);
    const r = await fetch('/api/guardian', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, decision, name: f.get('name'), relation: f.get('relation'), agree: f.get('agree') === 'on' }) });
    const b = await r.json();
    setBusy(false);
    if (r.ok) setDone(b.message); else setError(b.message);
  };
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 md:py-20">
      <p className="eyebrow text-muted">HACK THE DARKHAN 2027</p>
      <h1 className="font-display mt-2 text-5xl leading-none font-black uppercase">{t('Асран хамгаалагчийн зөвшөөрөл', 'Guardian consent')}</h1>
      {token === null ? (
        <div aria-busy="true" className="skeleton mt-6 h-40 rounded-md" />
      ) : !token || (error && !view) ? (
        <p role="alert" className="mt-6 rounded-md border-2 border-danger bg-danger-soft p-4 font-semibold text-danger">{error ? t(error) : t('Холбоос дутуу байна.', 'The link is incomplete.')}</p>
      ) : !view ? (
        <div aria-busy="true" className="skeleton mt-6 h-40 rounded-md" />
      ) : done ? (
        <p role="status" className="mt-6 rounded-md border-2 border-success bg-success-soft p-4 font-semibold text-success">{t(done)}</p>
      ) : view.withdrawn ? (
        <p role="status" className="mt-6 rounded-md border border-charcoal p-4">{t('Энэ зөвшөөрлийг цуцалсан байна.', 'This consent has been withdrawn.')}</p>
      ) : (
        <form className="mt-6 space-y-5" onSubmit={(e) => { e.preventDefault(); void decide(e.currentTarget, 'confirm'); }}>
          <p className="text-lg">{t(`${view.participant} HACK THE DARKHAN хакатонд оролцохоор бүртгүүлж, таныг асран хамгаалагчаар нэрлэсэн.`, `${view.participant} registered for HACK THE DARKHAN and named you as their guardian.`)}</p>
          <div className="rounded-md border-2 border-charcoal bg-paper p-4">
            <p className="flex flex-wrap items-center gap-2 font-bold"><ShieldCheck className="size-5 text-cobalt" aria-hidden />{view.policy ? (lang === 'mn' ? view.policy.titleMn : view.policy.titleEn) : t('Зөвшөөрлийн нөхцөл', 'Consent terms')}
              <StatusTag tone={view.policy?.approved ? 'success' : 'warning'}>{view.policy?.approved ? t('Батлагдсан', 'Approved') : 'DRAFT'}</StatusTag><span className="font-mono text-xs text-muted">v{view.policyVersion}</span></p>
            <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-sm">{view.policy ? (lang === 'mn' ? view.policy.bodyMn : view.policy.bodyEn) : t('Нэг өдрийн (07:00–22:00, 15 цаг) хакатон Дарханд, хонохгүй. Огноо, байршил, аюулгүй байдлын дүрэм баталгаажаагүй, зохион байгуулагч тантай холбогдож тайлбарлана. Хүүхдийн хоол, харшил, яаралтай холбоо барих мэдээлэл зөвхөн эрх бүхий зохион байгуулагчид харагдана.', 'A one-day (07:00–22:00, 15 hours) onsite hackathon in Darkhan, no overnight stay. Date, venue and safety rules are not yet confirmed; an organizer will contact you. Food, allergy and emergency information is visible only to authorised organizers.')}</div>
          </div>
          {view.confirmed && <p role="status" className="rounded-sm bg-cobalt-soft p-3 text-sm">{t('Та аль хэдийн зөвшөөрсөн. Зохион байгуулагчийн баталгаажуулалт хүлээгдэж байна.', 'You already agreed. Waiting for organizer verification.')}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm"><span className="field-label text-sm">{t('Таны нэр', 'Your name')}</span><input name="name" className="input mt-1" required minLength={2} maxLength={80} autoComplete="name" /></label>
            <label className="block text-sm"><span className="field-label text-sm">{t('Оролцогчийн хэн болох', 'Relationship to the participant')}</span><input name="relation" className="input mt-1" required minLength={2} maxLength={40} /></label>
          </div>
          <label className="choice"><input type="checkbox" name="agree" required /><span className="font-semibold">{t('Дээрх нөхцөлтэй танилцсан бөгөөд энэ шийдвэрийг өөрөө гаргаж байна', 'I have read the terms above and I am making this decision myself')}</span></label>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{t(error)}</p>}
          <p className="text-xs text-muted">{t('Энэ нь хууль ёсны баталгаатай цахим гарын үсэг биш. Зохион байгуулагч тантай утсаар эсвэл бичгээр тусад нь баталгаажуулна. Хүссэн үедээ энэ холбоосоор цуцалж болно.', 'This is not a certified electronic signature. An organizer confirms with you separately by phone or in writing. You can withdraw any time with this link.')}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-lg" disabled={busy}>{t('Зөвшөөрөх', 'I agree')}</button>
            <button type="button" className="btn btn-outline btn-lg" disabled={busy} onClick={(e) => { const f = e.currentTarget.form!; if (f.reportValidity()) void decide(f, 'withdraw'); }}>{t('Зөвшөөрөхгүй / цуцлах', 'Decline / withdraw')}</button>
          </div>
        </form>
      )}
    </section>
  );
}
