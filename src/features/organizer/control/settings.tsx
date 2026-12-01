'use client';

// Event facts (unconfirmed until marked), community links, AI controls and usage, retention, policies,
// staff duties and founder invitations.
import { Bot, KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';
import { Categories } from './categories';
import { Field, formValues, Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<any>;
const DUTIES = ['checkin', 'food', 'merch', 'equipment', 'safety', 'mentor', 'stage', 'finance', 'operations', 'marketing'] as const;
const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString().slice(0, 16) : '');
const fromLocal = (v: string) => (v ? new Date(`${v}:00+08:00`).toISOString() : null);

export function SettingsTab({ d, run, isAdmin }: { d: any; run: Run; isAdmin: boolean }) {
  const { t } = useLang();
  const { extra, user } = useDemo();
  const st = d.settings;
  const [code, setCode] = useState<string | null>(null);
  const staff = (extra?.users ?? []).filter((u) => u.roles.some((r) => r === 'crew' || r === 'organizer'));
  const dutyLabel: Record<string, string> = { checkin: t('Check-in', 'Check-in'), food: t('Хоол', 'Food'), merch: 'Merch', equipment: t('Тоног', 'Equipment'), safety: t('Аюулгүй байдал', 'Safety'), mentor: t('Ментор', 'Mentor'), stage: t('Тайз', 'Stage'), finance: t('Санхүү', 'Finance'), operations: 'Үйл ажиллагаа', marketing: 'Маркетинг' };

  return (
    <div className="space-y-5">
      {isAdmin && <Categories categories={d.categories} run={run} />}
      {user?.isOwner && <Panel title="Нийтийн хэрэглэгчийн бүртгэл">
        <p className="mb-3 text-sm text-muted">Имэйл баталгаажуулалт, сэргээх холбоос болон хүсэлтийн хязгаарыг бодит орчинд шалгасны дараа нээнэ.</p>
        <button type="button" className="btn btn-outline" onClick={() => void run('setPublicSignup', { approved: !st.publicSignupApproved })}>{st.publicSignupApproved ? 'Хаах' : 'Нээх'}</button>
      </Panel>}
      {user?.isOwner && <Panel title="Эвентийн зөвшөөрөл">
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries({ eventApplicationsApproved: 'Эвентийн анкет', matchingApproved: 'Баг бүрдүүлэлт', submissionsApproved: 'Төсөл илгээх', judgingApproved: 'Шүүлт' }).map(([gate, label]) => (
            <button key={gate} type="button" className="btn btn-outline" aria-pressed={!!st[gate]} onClick={() => void run('setReleaseGate', { gate, approved: !st[gate] })}>
              {label} · {st[gate] ? 'Зөвшөөрсөн' : 'Хаалттай'}
            </button>
          ))}
        </div>
      </Panel>}
      <Panel title={t('Эвентийн мэдээлэл', 'Event facts')} eyebrow={t('Баталгаажсан гэж тэмдэглэх хүртэл нийтэд «санал» гэж харагдана', 'Shown publicly as proposed until marked confirmed')}>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); const v = formValues(e.currentTarget); void run('updateEventFacts', { ...v, eventEndsAt: fromLocal(String(v.eventEndsAt)), countdownTo: fromLocal(String(v.countdownTo)) }); }}>
          <Field label={t('Байршил', 'Venue')} className="lg:col-span-2"><input name="venueName" className="input" defaultValue={st.venueName} maxLength={160} placeholder={t('Жишээ: 31-р сургуулийн урлагийн танхим (санал)', 'e.g. School No.31 arts hall (proposed)')} /></Field>
          <Field label={t('Огноо', 'Date')}><input name="eventDate" type="date" className="input" defaultValue={st.eventDate} /></Field>
          <div className="flex flex-col justify-end gap-1">
            <label className="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="venueConfirmed" defaultChecked={st.venueConfirmed} /> {t('Байршил баталгаажсан', 'Venue confirmed')}</label>
            <label className="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="dateConfirmed" defaultChecked={st.dateConfirmed} /> {t('Огноо баталгаажсан', 'Date confirmed')}</label>
          </div>
          <Field label={t('Тоолуур (UB цаг)', 'Countdown to (UB time)')}><input name="countdownTo" type="datetime-local" className="input" defaultValue={local(st.countdownTo)} /></Field>
          <Field label={t('Эвент дуусах (хадгалах хугацаа эндээс)', 'Event ends (retention starts)')}><input name="eventEndsAt" type="datetime-local" className="input" defaultValue={local(st.eventEndsAt)} /></Field>
          <Field label={t('Тайзны мессеж', 'Stage message')} className="lg:col-span-2"><input name="stageMessage" className="input" defaultValue={st.stageMessage} maxLength={280} /></Field>
          <Field label="Microsoft Teams (https)" className="lg:col-span-2" hint={t('Бүртгэлтэй оролцогчдод харагдана', 'Shown to registered participants')}><input name="teamsUrl" type="url" className="input" defaultValue={st.teamsUrl} maxLength={300} /></Field>
          <Field label="Discord (https)" className="lg:col-span-2" hint={t('13-аас доош насны бүлэгт харуулахгүй', 'Never shown to the under-13 band')}><input name="discordUrl" type="url" className="input" defaultValue={st.discordUrl} maxLength={300} /></Field>
          <button className="btn btn-primary lg:col-span-4 lg:justify-self-start">{t('Хадгалах', 'Save')}</button>
        </form>
      </Panel>

      <Panel title={t('Tarvaga AI ба Claude', 'Tarvaga AI & Claude')} eyebrow={t('Түлхүүргүй бол бүгд AI-гүйгээр ажиллана', 'Everything works without a key')} actions={<StatusTag tone={d.ai.configured ? 'success' : 'neutral'}>{d.ai.configured ? t('Түлхүүр тохируулсан', 'Key configured') : t('Түлхүүргүй', 'No key')}</StatusTag>}>
        <form className="grid gap-3 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void run('updateAiSettings', formValues(e.currentTarget)); }}>
          <div className="space-y-2">
            <label className="choice"><input type="checkbox" name="guideEnabled" defaultChecked={st.guideEnabled} /><span className="font-semibold">{t('Tarvaga AI (нийтийн сэдэв)', 'Tarvaga AI (public topics)')}</span></label>
            <label className="choice"><input type="checkbox" name="aiReviewEnabled" defaultChecked={st.aiReviewEnabled} /><span className="font-semibold">{t('Техникийн дүгнэлт', 'Technical review')}</span></label>
            <label className="choice"><input type="checkbox" name="aiMatchingEnabled" defaultChecked={st.aiMatchingEnabled} /><span className="font-semibold">{t('Баг бүрдүүлэлтийн эрэмбэ', 'Team-formation ranking')}</span></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('Туслах / өдөр', 'Guide / day')}><input name="guideDailyLimit" data-num type="number" min={0} max={2000} className="input" defaultValue={st.guideDailyLimit} /></Field>
            <Field label={t('Нэг хүн / өдөр', 'Per person / day')}><input name="guideCallerLimit" data-num type="number" min={0} max={50} className="input" defaultValue={st.guideCallerLimit} /></Field>
            <Field label={t('Дүгнэлт / өдөр', 'Reviews / day')}><input name="aiReviewDailyLimit" data-num type="number" min={0} max={500} className="input" defaultValue={st.aiReviewDailyLimit} /></Field>
            <Field label={t('Тохируулга / өдөр', 'Matching / day')}><input name="aiMatchingDailyLimit" data-num type="number" min={0} max={50} className="input" defaultValue={st.aiMatchingDailyLimit} /></Field>
          </div>
          <div className="rounded-md border border-line bg-white p-3 text-sm">
            <p className="flex items-center gap-2 font-bold"><Bot className="size-4" aria-hidden /> {t('Өнөөдрийн хэрэглээ', 'Usage today')}</p>
            <ul className="mt-2 space-y-1 font-mono text-xs">
              {(['guide', 'review', 'matching'] as const).map((b) => <li key={b}>{b}: {d.ai.usage[b]?.requests ?? 0} req · {d.ai.usage[b]?.tokens ?? 0} tok · <span className="text-muted">{d.ai.models[b]}</span></li>)}
            </ul>
          </div>
          <button className="btn btn-primary lg:col-span-3 lg:justify-self-start">{t('Хадгалах', 'Save')}</button>
        </form>
      </Panel>

      <Panel title={t('Ажилтны үүрэг', 'Staff duties')} eyebrow={t('Ажилтан зөвхөн үүрэгт шаардлагатай мэдээллийг харна', 'Crew see only what their duty needs')}>
        <Table head={[t('Ажилтан', 'Staff'), ...DUTIES.map((x) => dutyLabel[x])]} empty={t('Crew эрхтэй хэрэглэгч алга.', 'No crew users yet.')}
          rows={staff.map((u) => [<span key="n" className="font-semibold">{u.displayName}</span>, ...DUTIES.map((x) => {
            const on = (d.duties as any[]).some((r) => r.userId === u.id && r.duty === x) || u.roles.includes('organizer');
            return <input key={x} type="checkbox" aria-label={`${u.displayName} ${dutyLabel[x]}`} checked={on} disabled={!isAdmin || u.roles.includes('organizer')} onChange={(e) => void run('setDuty', { userId: u.id, duty: x, grant: e.target.checked })} />;
          })])} />
      </Panel>

      <Panel title={t('Бодлогын хувилбар', 'Policy versions')} eyebrow={`HTD_CONSENT_VERSION = ${st.consentVersion || '—'}`}>
        <form className="mb-3 grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('savePolicy', formValues(f)); }}>
          <Field label={t('Төрөл', 'Kind')}><select name="kind" className="input">{['rules', 'privacy', 'guardian', 'media', 'cross_border', 'safeguarding'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={t('Хувилбар', 'Version')}><input name="version" className="input" required pattern="[A-Za-z0-9._-]{1,30}" placeholder="2027-01-draft" /></Field>
          <Field label="Гарчиг (MN)"><input name="titleMn" className="input" required minLength={2} maxLength={160} /></Field>
          <Field label="Title (EN)"><input name="titleEn" className="input" required minLength={2} maxLength={160} /></Field>
          <Field label="Агуулга (MN)"><textarea name="bodyMn" className="input" rows={3} required minLength={10} /></Field>
          <Field label="Body (EN)"><textarea name="bodyEn" className="input" rows={3} required minLength={10} /></Field>
          <button className="btn btn-outline sm:justify-self-start"><Plus className="size-4" aria-hidden /> {t('Ноорог хадгалах', 'Save draft')}</button>
        </form>
        <Table head={[t('Төрөл', 'Kind'), t('Хувилбар', 'Version'), t('Гарчиг', 'Title'), t('Төлөв', 'Status'), '']} empty={t('Бодлого оруулаагүй. Hosted бүртгэл батлагдсан дүрэм, нууцлал, асран хамгаалагчийн бодлогогүйгээр нээгдэхгүй.', 'No policies yet. Hosted registration cannot open without approved rules, privacy and guardian policies.')}
          rows={(d.policies as any[]).map((p) => [p.kind, <span key="v" className="font-mono">{p.version}</span>, p.titleMn, <StatusTag key="s" tone={p.status === 'approved' ? 'success' : p.status === 'draft' ? 'pending' : 'neutral'}>{p.status === 'draft' ? 'DRAFT' : p.status}</StatusTag>,
            isAdmin && p.status === 'draft' ? <button key="a" type="button" className="btn btn-sm btn-outline" onClick={() => { if (window.confirm(t('Эзэмшигч энэ хувилбарыг албан ёсоор баталсан уу? (хууль зүйн хяналт, байгууллагын зөвшөөрөл)', 'Has the owner formally approved this version (legal review, institutional sign-off)?'))) void run('approvePolicy', { policyId: p.id, confirm: 'APPROVED BY OWNER' }); }}><ShieldCheck className="size-3.5" aria-hidden /> {t('Батлагдсан гэж тэмдэглэх', 'Record approval')}</button> : null])} />
      </Panel>

      {isAdmin && (
        <>
          <Panel title={t('Хадгалах хугацаа', 'Data retention')} eyebrow={t('Санал болгосон хугацаа — хууль зүйн шаардлага биш', 'Proposed periods — not legal requirements')}>
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run('updateRetention', formValues(e.currentTarget)); }}>
              <Field label={t('Эмзэг мэдээлэл (хоног)', 'Restricted data (days)')}><input name="retentionSensitiveDays" data-num type="number" min={1} max={3650} className="input w-28" defaultValue={st.retentionSensitiveDays} /></Field>
              <Field label={t('Үндсэн, шүүлтийн бүртгэл (хоног)', 'Basic & judging records (days)')}><input name="retentionBasicDays" data-num type="number" min={1} max={3650} className="input w-28" defaultValue={st.retentionBasicDays} /></Field>
              <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="legalHold" defaultChecked={st.legalHold} /> {t('Хууль ёсны саатуулга', 'Legal hold')}</label>
              <button className="btn btn-outline">{t('Хадгалах', 'Save')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => void run('runRetention', { dryRun: true })}>{t('Туршилт', 'Dry run')}</button>
              <button type="button" className="btn btn-danger" onClick={() => { if (window.confirm(t('Хугацаа хэтэрсэн мэдээллийг бүрмөсөн устгах уу?', 'Permanently delete data past its retention period?'))) void run('runRetention', { dryRun: false }); }}>{t('Цэвэрлэх', 'Purge')}</button>
            </form>
          </Panel>
          <Panel title={t('Хаалттай туршилтын урилга', 'Private testing invitations')} eyebrow={t('Нийтийн бүртгэл хаалттай үед нэрлэсэн хүн л бүртгүүлнэ', 'Named people can sign up while public sign-up is closed')}>
            <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const out = await run('createInvite', formValues(f)); if (out?.meta?.code) setCode(String(out.meta.code)); f.reset(); }}>
              <Field label={t('Имэйл', 'Email')}><input name="email" type="email" className="input w-64" required /></Field>
              <Field label={t('Тэмдэглэл', 'Note')}><input name="note" className="input w-48" maxLength={120} /></Field>
              <Field label={t('Хоног', 'Days')}><input name="days" data-num type="number" min={1} max={30} defaultValue={7} className="input w-20" /></Field>
              <button className="btn btn-primary"><KeyRound className="size-4" aria-hidden /> {t('Урилга үүсгэх', 'Create invitation')}</button>
            </form>
            {code && <p role="status" className="mb-3 rounded-md border border-line-strong bg-orange/20 p-3 text-sm">{t('Нэг удаа харагдана — аюулгүй сувгаар дамжуулна уу:', 'Shown once — share it over a secure channel:')} <span className="font-mono text-base font-bold">{code}</span></p>}
            <Table head={[t('Имэйл', 'Email'), t('Тэмдэглэл', 'Note'), t('Дуусах', 'Expires'), t('Төлөв', 'Status'), '']} empty={t('Урилга алга.', 'No invitations.')}
              rows={(d.invites as any[]).map((i) => [i.email, i.note, i.expiresAt.slice(0, 10), i.used ? t('Ашигласан', 'Used') : new Date(i.expiresAt) < new Date() ? t('Дууссан', 'Expired') : t('Идэвхтэй', 'Active'), !i.used && new Date(i.expiresAt) > new Date() ? <button key="r" type="button" className="btn btn-sm btn-ghost" onClick={() => void run('revokeInvite', { inviteId: i.id })}>{t('Цуцлах', 'Revoke')}</button> : null])} />
            <p className="mt-3 text-xs text-muted">{t('Үүсгэн байгуулагчдын бүртгэлд ажилтны эрх олгохдоо HTD_STAFF_EMAILS болон хоёр алхамт баталгаажуулалт шаардлагатай.', 'Staff roles for founder accounts also need HTD_STAFF_EMAILS and two-step verification.')}</p>
          </Panel>
        </>
      )}
    </div>
  );
}
