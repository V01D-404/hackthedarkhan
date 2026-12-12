'use client';

// Real event registration (live mode). Seven short steps, minimum necessary data, conditional fields.
// Non-sensitive answers autosave to the server-side draft; health, dietary, emergency, guardian and contact
// fields never leave this form until the final submit (and are never stored in localStorage).
import { ArrowRight, CircleAlert, Lock, MailCheck, MailWarning, Send, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Reveal } from '@/components/motion/reveal';
import { cx, FieldError, Panel, StatusTag, trackSwatch } from '@/components/ui/primitives';
import { Stepper } from '@/components/ui/stepper';
import { useToast } from '@/components/ui/toast';
import { TicketCard } from '@/features/ticket/ticket-card';
import { A, type ApplicationForm } from '@/lib/demo/actions';
import { AGE_BANDS, CATEGORIES, EXPERIENCE, SKILLS } from '@/lib/demo/config';
import { SkillsEditor } from '@/features/team/team-recruiting';
import { currentApplicant } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { validateApplication } from '@/lib/demo/transitions';
import type { Applicant, Skill } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';
import { detailSchema, EDUCATION, FIELD_ERRORS, FOOD, INTERESTS, SHIRT, TRANSPORT } from '@/lib/registration';

const BANNER: Record<string, { cls: string; title: L; text: L }> = {
  review: { cls: 'border-cobalt/40 bg-cobalt-soft text-cobalt-ink', title: l('Асран хамгаалагчийн зөвшөөрөл хүлээгдэж байна', 'Waiting for guardian consent'), text: l('Асран хамгаалагч тань имэйлээр ирсэн холбоосоор зөвшөөрч, зохион байгуулагч баталгаажуулсны дараа суудал байвал автоматаар бүртгэгдэнэ. Хүлээгдэж буй үед суудал хадгалагдахгүй.', 'Once your guardian agrees via the emailed link and an organizer verifies, you are registered automatically if seats remain. No seat is held while pending.') },
  accepted: { cls: 'border-success/40 bg-success-soft text-success', title: l('Бүртгэл баталгаажсан', 'Registered'), text: l('Таны QR тасалбар бэлэн. Одоо багаа бүрдүүлээрэй.', 'Your QR ticket is ready. Build your team next.') },
  waitlist: { cls: 'border-warning/50 bg-warning-soft text-warning', title: l('Хүлээлгийн жагсаалтад', 'On the waitlist'), text: l('Суудал гарвал мэдэгдэнэ.', 'We will tell you if a seat opens.') },
  withdrawn: { cls: 'border-danger/40 bg-danger-soft text-danger', title: l('Бүртгэл цуцлагдсан', 'Registration cancelled'), text: l('Асуух зүйл байвал зохион байгуулагчид хандана уу.', 'Contact an organizer with any questions.') },
};

type GuardianState = { email: string; confirmed: boolean; verified: boolean; withdrawn: boolean } | null;

export function LiveApply() {
  const { state, user, extra } = useDemo();
  const { t } = useLang();
  const { act } = useToast();
  const me = currentApplicant(state);
  const [guardian, setGuardian] = useState<GuardianState>(null);
  useEffect(() => {
    if (!user || me?.status !== 'review') return;
    fetch('/api/ops/me', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((b) => b && setGuardian(b.data.guardian)).catch(() => undefined);
  }, [user, me?.status]);
  if (!user) return null;

  const pendingGuardian = me?.status === 'review' && extra?.me?.guardianRecorded && !extra.me.guardianVerified;
  if (me?.status === 'review' && extra?.applicationsOpen && !pendingGuardian) return <Form existing={me} />;
  if (me) {
    const b = BANNER[me.status] ?? BANNER.review;
    return (
      <div className="anim-rise grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div role="status" className={cx('rounded-md border p-4', b.cls)}>
            <p className="font-bold">{t(b.title)}</p>
            <p className="mt-1 text-sm text-charcoal">{t(b.text)}</p>
          </div>
          {pendingGuardian && (
            <Panel title={t('Зөвшөөрлийн явц', 'Consent progress')}>
              <ol className="space-y-3 text-sm">
                <Milestone done label={t('Бүртгэлийн мэдээлэл илгээсэн', 'Registration details sent')} />
                <Milestone done={!!guardian?.confirmed} label={t(`Асран хамгаалагч холбоосоор зөвшөөрөх${guardian?.email ? ` (${guardian.email})` : ''}`, `Guardian agrees by link${guardian?.email ? ` (${guardian.email})` : ''}`)} />
                <Milestone done={!!guardian?.verified} label={t('Зохион байгуулагч тусад нь баталгаажуулах', 'Organizer verifies separately')} />
                <Milestone done={false} label={t('Суудал шалгаж, QR тасалбар автоматаар олгох', 'Seat check and automatic QR ticket')} />
              </ol>
              {!guardian?.confirmed && (
                <button type="button" className="btn btn-outline btn-sm mt-4" onClick={() => act(A.live('resendGuardianLink', {}))}>
                  <MailCheck className="size-4" aria-hidden /> {t('Холбоосыг дахин илгээх', 'Resend the link')}
                </button>
              )}
            </Panel>
          )}
          {['accepted', 'review', 'waitlist'].includes(me.status) && <SkillsEditor key={me.skills.join('|')} skills={me.skills} />}
          {me.ticketToken && <TicketCard applicant={me} />}
        </div>
        {me.status === 'accepted' && (
          <Panel className="self-start lg:col-span-5" title={t('Дараагийн алхам', 'Next step')}>
            <Link href="/builder" className="btn btn-primary w-full">
              {t('Самбар руу', 'Go to my dashboard')} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Panel>
        )}
      </div>
    );
  }
  if (!extra?.applicationsOpen)
    return (
      <div className="anim-rise max-w-xl rounded-lg border-2 border-charcoal bg-paper p-6">
        <StatusTag tone="pending">{t('Нээгдээгүй', 'Not open')}</StatusTag>
        <p className="mt-3 text-lg font-bold">{t('Хакатоны бүртгэл хаалттай байна.', 'Registration is not open yet.')}</p>
        <p className="mt-1 text-sm text-muted">{t('Огноо, байршил, дүрэм, зөвшөөрөл баталгаажсаны дараа нээгдэнэ.', 'It opens once the date, venue, rules and approvals are confirmed.')}</p>
      </div>
    );
  if (!user.emailVerified)
    return (
      <Link href="/account" className="anim-rise flex max-w-xl items-center gap-3 rounded-lg border-2 border-warning bg-warning-soft p-5 font-semibold text-warning">
        <MailWarning className="size-6 shrink-0" aria-hidden />
        {t('Бүртгүүлэхийн өмнө имэйлээ баталгаажуулна уу.', 'Verify your email before registering.')}
        <ArrowRight className="ml-auto size-4" aria-hidden />
      </Link>
    );
  return <Form />;
}

function Milestone({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 text-[10px] font-black', done ? 'border-success bg-success text-paper' : 'border-line-strong')}>{done ? '✓' : ''}</span>
      <span className={cx(done ? 'text-charcoal' : 'text-muted')}>{label}<span className="sr-only">{done ? ' ✓' : ''}</span></span>
    </li>
  );
}

interface Draft {
  displayName: string;
  ageBand: string; experience: string; category: string; affiliation: string; teamPreference: string;
  skills: Skill[]; openToTeam: boolean; consentExample: boolean; guardianExample: boolean; guardianName: string; guardianContact: string;
  legalName: string; phone: string; education: string; organization: string; grade: string; province: string; city: string;
  travel: 'local' | 'travelling'; transport: string; arrival: string; departure: string; travelHelp: boolean;
  interests: string[]; teamCode: string; eventDayMatching: boolean;
  foodPreference: string; tshirtSize: string; mediaConsent: boolean; expoPermission: boolean; crossBorderConsent: boolean; privacyConsent: boolean;
  allergies: string; dietary: string; accessibility: string; comfort: string;
  emergencyName: string; emergencyPhone: string; emergencyRelation: string; minorArrangement: string; guardianRelation: string; guardianEmail: string;
}

/** Fields autosaved to the server draft (nothing restricted). */
const DRAFTED = ['ageBand', 'affiliation', 'experience', 'category', 'teamPreference', 'skills', 'openToTeam', 'education', 'organization', 'grade', 'province', 'city', 'travel', 'transport', 'interests', 'eventDayMatching', 'tshirtSize', 'teamCode'] as const;

const STEP_FIELDS: string[][] = [
  ['legalName', 'phone', 'ageBand'],
  ['education', 'organization', 'grade', 'province', 'transport', 'affiliation'],
  ['experience', 'skills'],
  ['category', 'teamPreference'],
  ['foodPreference', 'tshirtSize'],
  ['emergencyName', 'emergencyPhone', 'emergencyRelation', 'guardianName', 'guardianContact', 'guardianEmail', 'guardianRelation', 'consentExample', 'guardianExample', 'privacyConsent', 'crossBorderConsent'],
  [],
];

function Group({ n, title, children }: { n: string; title: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-charcoal py-6 md:grid-cols-[200px_1fr] md:gap-8">
      <h2 className="flex items-baseline gap-3 md:block">
        <span className="font-mono text-sm font-semibold text-muted">{n}</span>
        <span className="font-display block text-2xl leading-none font-extrabold uppercase md:mt-1">{title}</span>
      </h2>
      <div className="space-y-6">{children}</div>
    </section>
  );
}

function Form({ existing }: { existing?: Applicant }) {
  const { extra, user } = useDemo();
  const { act, notify } = useToast();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, L>>({});
  const [d, setD] = useState<Draft>({
    displayName: user!.displayName, ageBand: existing?.ageBand ?? '', experience: existing?.experience ?? '', skills: existing?.skills ?? [], category: existing?.category ?? '',
    affiliation: existing?.affiliation ?? '', teamPreference: existing?.teamPreference ?? '', openToTeam: existing?.openToTeam ?? false, consentExample: false, guardianExample: false,
    guardianName: '', guardianContact: '', legalName: '', phone: '', education: '', organization: '', grade: '', province: '', city: '', travel: 'local', transport: '', arrival: '', departure: '',
    travelHelp: false, interests: [], teamCode: '', eventDayMatching: false, foodPreference: 'standard', tshirtSize: '', mediaConsent: false, expoPermission: false, crossBorderConsent: false,
    privacyConsent: false, allergies: '', dietary: '', accessibility: '', comfort: '', emergencyName: '', emergencyPhone: '', emergencyRelation: '', minorArrangement: '', guardianRelation: '', guardianEmail: '',
  });
  const tracks = (extra?.trackSeats ?? []).filter((track) => !track.archived || track.id === existing?.category);
  const chosenTrack = tracks.find((track) => track.id === d.category);
  const steps = [t('Та', 'You'), t('Сургууль, байршил', 'Study & location'), t('Ур чадвар', 'Skills'), t('Чиглэл, баг', 'Track & team'), t('Хоол, тав тух', 'Food & comfort'), t('Аюулгүй байдал, зөвшөөрөл', 'Safety & consent'), t('Нягтлах', 'Review')];
  const last = steps.length - 1;
  const [step, setStep] = useState(0);
  const [draftStatus, setDraftStatus] = useState<'loading' | 'ready' | 'saving' | 'saved' | 'error'>('loading');
  const draftQueue = useRef(Promise.resolve());
  const draftRevision = useRef(0);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const lockedAgeBand = existing?.ageBand;
  const lockedCategory = existing?.category;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/enrollment-draft', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Draft unavailable');
        const payload = await response.json();
        if (controller.signal.aborted) return;
        if (payload.draft) setD((current) => ({ ...current, ...payload.draft, ...(lockedAgeBand && lockedCategory ? { ageBand: lockedAgeBand, category: lockedCategory } : {}) }));
        setDraftLoaded(true);
        setDraftStatus('ready');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setDraftLoaded(true);
        setDraftStatus('error');
      });
    return () => controller.abort();
  }, [lockedAgeBand, lockedCategory]);

  const drafted = JSON.stringify(Object.fromEntries(DRAFTED.map((k) => [k, d[k]])));
  useEffect(() => {
    const revision = draftRevision.current;
    if (!draftLoaded || !revision || busy) return;
    const timeout = setTimeout(() => {
      draftQueue.current = draftQueue.current.then(async () => {
        try {
          const response = await fetch('/api/enrollment-draft', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: drafted });
          if (draftRevision.current === revision) setDraftStatus(response.ok ? 'saved' : 'error');
        } catch {
          if (draftRevision.current === revision) setDraftStatus('error');
        }
      });
    }, 700);
    return () => clearTimeout(timeout);
  }, [drafted, draftLoaded, busy]);

  function move(to: number) {
    setStep(to);
    setErrors({});
    requestAnimationFrame(() => heading.current?.focus());
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    if ((DRAFTED as readonly string[]).includes(k)) {
      draftRevision.current += 1;
      setDraftStatus('saving');
    }
    setD((x) => ({ ...x, [k]: v }));
    setErrors((e) => {
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  };
  const minor = d.ageBand !== '' && d.ageBand !== 'Open';
  const toggle = (s: Skill) => set('skills', d.skills.includes(s) ? d.skills.filter((x) => x !== s) : [...d.skills, s]);
  const toggleInterest = (s: string) => set('interests', d.interests.includes(s) ? d.interests.filter((x) => x !== s) : d.interests.length >= 5 ? d.interests : [...d.interests, s]);
  // The legacy "affiliation" field is derived from education + province for older screens.
  const affiliation = d.education === 'school' ? 'school' : d.education === 'university' ? 'university' : /дархан|darkhan/i.test(d.province) || !d.province ? 'independent' : 'province';
  const detail = () => ({ ...d, guardianEmail: minor ? d.guardianEmail : '', guardianRelation: minor ? d.guardianRelation : '', minorArrangement: minor ? d.minorArrangement : '' });

  function validate(upTo: number) {
    const base = validateApplication({ ...d, affiliation } as unknown as ApplicationForm, upTo === last ? undefined : Math.min(upTo, 4) as never);
    const e: Record<string, L> = {};
    const allowed = new Set(STEP_FIELDS.slice(0, upTo + 1).flat());
    for (const [k, v] of Object.entries(base)) if (allowed.has(k)) e[k] = v;
    const parsed = detailSchema.safeParse(detail());
    if (!parsed.success) for (const issue of parsed.error.issues) {
      const k = String(issue.path[0]);
      if (allowed.has(k) && FIELD_ERRORS[k]) e[k] = FIELD_ERRORS[k];
    }
    if (upTo >= 5 && minor) {
      if (d.guardianName.trim().length < 2) e.guardianName = l('Асран хамгаалагчийн нэрийг бичнэ үү.', 'Enter the guardian’s name.');
      if (d.guardianContact.trim().length < 5) e.guardianContact = l('Асран хамгаалагчийн утсыг бичнэ үү.', 'Enter the guardian’s phone.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.guardianEmail)) e.guardianEmail = FIELD_ERRORS.guardianEmail;
      else if (d.guardianEmail.toLowerCase() === user!.email) e.guardianEmail = l('Асран хамгаалагчийн имэйл таны имэйлээс өөр байх ёстой.', 'Must differ from your own email.');
      if (d.guardianRelation.trim().length < 2) e.guardianRelation = FIELD_ERRORS.guardianRelation;
    }
    return e;
  }

  const submit = async () => {
    const e = validate(step);
    setErrors(e);
    if (Object.keys(e).length) {
      notify(l('Дутуу хэсгийг бөглөнө үү.', 'Fill in the missing parts.'), 'error');
      return;
    }
    if (step < last) return move(step + 1);
    setBusy(true);
    const { legalName, phone, ...rest } = detail();
    void rest;
    await act(A.submitApplication({ ...d, affiliation, detail: { ...detail(), legalName, phone } } as unknown as ApplicationForm));
    setBusy(false);
  };

  const radio = (name: keyof Draft, value: string, title: ReactNode, sub?: ReactNode) => (
    <label key={value} className="choice">
      <input type="radio" name={name} value={value} checked={d[name] === value} disabled={!draftLoaded || (!!existing && (name === 'ageBand' || name === 'category'))} onChange={() => set(name, value as never)} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}
      </span>
    </label>
  );
  const input = (k: keyof Draft, label: string, o: { type?: string; max?: number; hint?: string; auto?: string; required?: boolean } = {}) => (
    <div>
      <label htmlFor={`f-${k}`} className="field-label text-sm">{label}{o.required === false && <span className="ml-1 font-normal text-muted">({t('заавал биш', 'optional')})</span>}</label>
      <input id={`f-${k}`} type={o.type ?? 'text'} autoComplete={o.auto} className="input mt-1" maxLength={o.max ?? 120} value={String(d[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} aria-invalid={!!errors[k as string]} aria-describedby={errors[k as string] ? `${k}-err` : o.hint ? `${k}-hint` : undefined} />
      {o.hint && <p id={`${k}-hint`} className="mt-1 text-xs text-muted">{o.hint}</p>}
      <FieldError id={`${k}-err`} message={errors[k as string] && t(errors[k as string])} />
    </div>
  );
  const area = (k: keyof Draft, label: string, hint?: string, max = 300) => (
    <div>
      <label htmlFor={`f-${k}`} className="field-label text-sm">{label} <span className="font-normal text-muted">({t('заавал биш', 'optional')})</span></label>
      <textarea id={`f-${k}`} rows={2} className="input mt-1" maxLength={max} value={String(d[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
  const check = (k: keyof Draft, title: string, sub?: string) => (
    <label className="choice">
      <input type="checkbox" checked={!!d[k]} onChange={(e) => set(k, e.target.checked as never)} aria-invalid={!!errors[k as string]} />
      <span>
        <span className="font-semibold">{title}</span>
        {sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}
      </span>
    </label>
  );
  const err = (k: string) => <FieldError id={`${k}-err`} message={errors[k] && t(errors[k])} />;
  const list = Object.values(errors);
  const restricted = (
    <p className="flex items-start gap-2 rounded-sm border border-cobalt/30 bg-cobalt-soft p-3 text-xs text-cobalt-ink">
      <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {t('Хязгаарлагдсан мэдээлэл: зөвхөн үүрэг бүхий зохион байгуулагч харна. Нийтийн профайл, AI, ерөнхий бүртгэлд орохгүй, ноорог болж хадгалагдахгүй.', 'Restricted: only organizers with the relevant duty see this. Never shown publicly, never sent to AI, never drafted.')}
    </p>
  );

  return (
    <Reveal>
      <form noValidate className="max-w-4xl" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="mb-5 rounded-lg border border-charcoal bg-paper p-4">
          <Stepper steps={steps} current={step} orientation="horizontal" onSelect={(i) => (i < step ? move(i) : undefined)} />
          <h2 ref={heading} tabIndex={-1} className="mt-3 font-display text-3xl font-black">{steps[step]}</h2>
          <p role="status" className="text-xs text-muted">
            {draftStatus === 'loading' ? t('Ноорог ачаалж байна…', 'Loading draft…') : draftStatus === 'saving' ? t('Хадгалж байна…', 'Saving…') : draftStatus === 'saved' ? t('Ноорог хадгалагдсан', 'Draft saved') : draftStatus === 'error' ? t('Ноорог хадгалалтыг шалгана уу.', 'Check draft saving.') : t('Энгийн сонголтууд автоматаар хадгалагдана; эмзэг мэдээлэл хадгалагдахгүй.', 'Basic answers autosave; sensitive details do not.')}
          </p>
        </div>
        {list.length > 0 && (
          <div role="alert" className="anim-shake mb-6 flex gap-3 rounded-md border border-danger/40 bg-danger-soft p-4 text-danger">
            <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <ul className="list-disc pl-4 text-sm font-medium">{list.map((e) => <li key={e.en}>{t(e)}</li>)}</ul>
          </div>
        )}

        {step === 0 && (
          <Group n="01" title={t('Та', 'You')}>
            <p className="text-lg font-bold">{user!.displayName} <span className="font-mono text-sm font-normal text-muted">{user!.email} ✓</span></p>
            <div className="grid gap-4 sm:grid-cols-2">
              {input('legalName', t('Овог, нэр (бүтнээр)', 'Full name'), { max: 80, auto: 'name', hint: t('Гэрчилгээ, бүртгэлд ашиглана. Нийтэд харагдахгүй.', 'Used for certificates and check-in. Not public.') })}
              {input('phone', t('Утас', 'Phone'), { type: 'tel', max: 24, auto: 'tel', hint: t('Зөвхөн эвентийн яаралтай мэдээлэлд.', 'Only for urgent event contact.') })}
            </div>
            <fieldset>
              <legend className="field-label">{t('Насны бүлэг', 'Age band')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">{AGE_BANDS.map((b) => radio('ageBand', b.id, t(b.range)))}</div>
              {err('ageBand')}
              {minor && <p className="mt-2 text-sm text-cobalt-ink">{t('18-аас доош бол асран хамгаалагчийн баталгаажсан зөвшөөрөл шаардлагатай. 5-р алхамд мэдээллийг нь оруулна.', 'Under 18 needs verified guardian consent. You add their details in step 5.')}</p>}
            </fieldset>
          </Group>
        )}

        {step === 1 && (
          <Group n="02" title={t('Сургууль, байршил', 'Study & location')}>
            <fieldset>
              <legend className="field-label">{t('Та одоо', 'You are')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{EDUCATION.map((x) => radio('education', x.id, t(x.label)))}</div>
              {err('education')}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              {input('organization', d.education === 'employed' ? t('Байгууллага', 'Organization') : t('Сургуулийн нэр', 'School / university'), { max: 120, auto: 'organization' })}
              {(d.education === 'school' || d.education === 'university') && input('grade', d.education === 'school' ? t('Анги', 'Grade') : t('Курс', 'Year'), { max: 40, required: d.education === 'school' })}
              {input('province', t('Аймаг / хот', 'Province / city'), { max: 60, auto: 'address-level1' })}
              {input('city', t('Сум / дүүрэг', 'Soum / district'), { max: 60, required: false, auto: 'address-level2' })}
            </div>
            <fieldset>
              <legend className="field-label">{t('Эвентэд хэрхэн ирэх вэ', 'Getting there')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {radio('travel', 'local', t('Дарханд амьдардаг', 'I live in Darkhan'))}
                {radio('travel', 'travelling', t('Өөр газраас ирнэ', 'Travelling in'), t('Хүрэх, буцах цагийг зохион байгуулалтад ашиглана', 'Helps with arrival planning'))}
              </div>
            </fieldset>
            {d.travel === 'travelling' && (
              <div className="anim-rise grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="f-transport" className="field-label text-sm">{t('Тээвэр', 'Transport')}</label>
                  <select id="f-transport" className="input mt-1" value={d.transport} onChange={(e) => set('transport', e.target.value)} aria-invalid={!!errors.transport}>
                    <option value="">—</option>
                    {TRANSPORT.filter((x) => x.id !== 'local').map((x) => <option key={x.id} value={x.id}>{t(x.label)}</option>)}
                  </select>
                  {err('transport')}
                </div>
                {input('arrival', t('Ойролцоогоор ирэх цаг', 'Approx. arrival'), { max: 40, required: false })}
                {input('departure', t('Буцах цаг', 'Approx. departure'), { max: 40, required: false })}
                <div className="sm:col-span-3">{check('travelHelp', t('Аялал, байрны зөвлөгөө хэрэгтэй', 'I need travel or accommodation guidance'), t('Зардал хариуцахгүй; зөвхөн мэдээлэл, зөвлөгөө.', 'Not a paid service — guidance only.'))}</div>
              </div>
            )}
          </Group>
        )}

        {step === 2 && (
          <Group n="03" title={t('Ур чадвар', 'Skills')}>
            <fieldset>
              <legend className="field-label">{t('Туршлага', 'Experience')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">{EXPERIENCE.map((x) => radio('experience', x.id, t(x.label), t(x.hint)))}</div>
              {err('experience')}
            </fieldset>
            <fieldset>
              <legend className="field-label">{t('Ур чадвар', 'Skills')} <span className="font-mono text-xs font-normal text-muted">{d.skills.length}/4</span></legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {SKILLS.map((s) => {
                  const on = d.skills.includes(s.id);
                  const disabled = !on && d.skills.length >= 4;
                  return (
                    <label key={s.id} className={cx('inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm font-semibold transition-colors duration-200 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-cobalt', on ? 'border-charcoal bg-charcoal text-paper' : 'border-line-strong bg-white hover:border-charcoal', disabled && 'cursor-not-allowed opacity-45')}>
                      <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => toggle(s.id)} />
                      <span aria-hidden className={cx('size-2 rounded-[1px] transition-colors', on ? 'bg-orange' : 'bg-line-strong')} />
                      {t(s.label)}
                    </label>
                  );
                })}
              </div>
              {err('skills')}
            </fieldset>
            <fieldset>
              <legend className="field-label">{t('Сонирхол', 'Interests')} <span className="font-mono text-xs font-normal text-muted">{d.interests.length}/5 · {t('заавал биш', 'optional')}</span></legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {INTERESTS.map((x) => {
                  const on = d.interests.includes(x.id);
                  return (
                    <label key={x.id} className={cx('inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-sm font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-cobalt', on ? 'border-cobalt bg-cobalt text-paper' : 'border-line-strong bg-white hover:border-charcoal')}>
                      <input type="checkbox" className="sr-only" checked={on} onChange={() => toggleInterest(x.id)} />
                      {t(x.label)}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </Group>
        )}

        {step === 3 && (
          <Group n="04" title={t('Чиглэл, баг', 'Track & team')}>
            <fieldset>
              <legend className="sr-only">{t('Чиглэл', 'Track')}</legend>
              <div className="grid gap-2 md:grid-cols-3">
                {tracks.map((c) => radio('category', c.id, <span className="flex items-center gap-2"><span aria-hidden className={cx('size-2.5 rounded-[1px]', trackSwatch[c.id as keyof typeof trackSwatch] ?? 'bg-charcoal')} />{t(CATEGORIES.find((item) => item.id === c.id && item.name === c.name)?.mn ?? c.name, c.nameEn)}</span>, <span className="mt-1 block font-mono text-xs">{t(`Суудал ${c.used}/${c.capacity}`, `Seats ${c.used}/${c.capacity}`)}</span>))}
              </div>
              {err('category')}
            </fieldset>
            <fieldset>
              <legend className="field-label">{t('Баг', 'Team')}</legend>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                {radio('teamPreference', 'have-team', t('Багтай', 'I have a team'))}
                {radio('teamPreference', 'find-team', t('Багийн гишүүн хайж байна', 'Looking for teammates'))}
                {radio('teamPreference', 'solo', t('Ганцаараа', 'Participating alone'), t('Дүрэм хүлээгдэж буй', 'Rules pending'))}
              </div>
              {err('teamPreference')}
            </fieldset>
            {d.teamPreference === 'have-team' && input('teamCode', t('Багийн код', 'Team code'), { max: 12, required: false, hint: t('Багийн ахлагчийн самбарт харагдах 6 тэмдэгт. Бүртгэл баталгаажмагц багт нэгдэнэ.', 'The 6-character code from your team lead’s dashboard. You join once registered.') })}
            {check('eventDayMatching', t('Эвентийн өдөр AI-тай баг бүрдүүлэлтэд оролцоно', 'I’m open to event-day team matching'), t('Check-in хийсний дараа баталгаажуулна. Санал болгосон багийг зөвшөөрөх эсвэл татгалзах эрхтэй.', 'You confirm after check-in and can accept or decline any suggestion.'))}
            {check('openToTeam', t('Бүртгэлийн үед багийн санал болголтод харагдах', 'Show me in pre-event team suggestions'), t('Зөвхөн ижил насны бүлгийн бүртгэлтэй оролцогчдод.', 'Only to registered participants in the same age band.'))}
          </Group>
        )}

        {step === 4 && (
          <Group n="05" title={t('Хоол, тав тух', 'Food & comfort')}>
            <fieldset>
              <legend className="field-label">{t('Хоолны сонголт', 'Food preference')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">{FOOD.map((x) => radio('foodPreference', x.id, t(x.label)))}</div>
            </fieldset>
            <fieldset>
              <legend className="field-label">{t('Футболкийн хэмжээ', 'T-shirt size')}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {SHIRT.map((z) => (
                  <label key={z} className={cx('inline-flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-sm border px-3 font-mono text-sm font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-cobalt', d.tshirtSize === z ? 'border-charcoal bg-orange text-charcoal' : 'border-line-strong bg-white')}>
                    <input type="radio" name="tshirtSize" className="sr-only" checked={d.tshirtSize === z} onChange={() => set('tshirtSize', z)} />{z}
                  </label>
                ))}
              </div>
              {err('tshirtSize')}
            </fieldset>
            {restricted}
            <div className="grid gap-4 sm:grid-cols-2">
              {area('allergies', t('Хоолны харшил', 'Food allergies'), undefined, 200)}
              {area('dietary', t('Хоолны бусад хязгаарлалт', 'Other dietary restrictions'), undefined, 200)}
              {area('accessibility', t('Хүртээмжийн хэрэгцээ', 'Accessibility needs'), t('Жишээ: тэргэнцэр, сонсголын туслалцаа', 'e.g. wheelchair access, hearing support'))}
              {area('comfort', t('Тав тух, аюулгүй байдлын бусад хэрэгцээ', 'Other comfort or safety needs'))}
            </div>
          </Group>
        )}

        {step === 5 && (
          <Group n="06" title={t('Аюулгүй байдал, зөвшөөрөл', 'Safety & consent')}>
            {restricted}
            <div className="grid gap-4 sm:grid-cols-3">
              {input('emergencyName', t('Яаралтай үед холбогдох хүн', 'Emergency contact'), { max: 80 })}
              {input('emergencyPhone', t('Түүний утас', 'Their phone'), { type: 'tel', max: 24 })}
              {input('emergencyRelation', t('Таны хэн болох', 'Relationship'), { max: 40 })}
            </div>
            {minor && (
              <div className="anim-rise space-y-4 rounded-md border-2 border-charcoal p-4">
                <p className="flex items-center gap-2 font-bold"><ShieldCheck className="size-5 text-cobalt" aria-hidden /> {t('18-аас доош — асран хамгаалагч', 'Under 18 — guardian')}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input('guardianName', t('Асран хамгаалагчийн нэр', 'Guardian name'), { max: 80 })}
                  {input('guardianRelation', t('Таны хэн болох', 'Relationship to you'), { max: 40 })}
                  {input('guardianContact', t('Утас', 'Phone'), { type: 'tel', max: 120 })}
                  {input('guardianEmail', t('Имэйл (зөвшөөрлийн холбоос очно)', 'Email (receives the consent link)'), { type: 'email', max: 254 })}
                </div>
                {area('minorArrangement', t('Хүргэж өгөх, авах зохицуулалт', 'Drop-off and pick-up arrangement'), t('Жишээ: ээж 21:00-д авна. Check-out хийхэд ажилтан шалгана.', 'e.g. collected by mother at 21:00. Crew checks this at check-out.'))}
                {check('guardianExample', t('Асран хамгаалагчдаа энэ бүртгэлийн талаар хэлсэн', 'I have told my guardian about this registration'))}
                {err('guardianExample')}
                <p className="text-xs text-muted">{t('Асран хамгаалагчид тусдаа холбоос очиж, тэд өөрсдөө шийднэ. Дараа нь зохион байгуулагч утсаар эсвэл бичгээр баталгаажуулна. Энэ нь хууль ёсны цахим гарын үсэг биш.', 'Your guardian receives their own link and decides themselves; an organizer then confirms by phone or in writing. This is not a certified electronic signature.')}</p>
              </div>
            )}
            {extra?.enrollmentPolicies?.length ? (
              <div className="space-y-2">
                {extra.enrollmentPolicies.filter((policy) => policy.kind !== 'guardian' || minor).map((policy) => (
                  <details key={policy.kind} className="rounded border border-line bg-paper p-3">
                    <summary className="cursor-pointer font-semibold">{t(policy.titleMn, policy.titleEn)} · {policy.version}</summary>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm">{t(policy.bodyMn, policy.bodyEn)}</p>
                  </details>
                ))}
              </div>
            ) : <p className="rounded-sm border border-dashed border-warning bg-warning-soft p-3 text-sm font-medium text-warning">
              {t('Дүрэм, нууцлал, зөвшөөрлийн бичиг баримт төслийн шатанд (DRAFT) — хууль зүйн хяналт, батлалт хийгдээгүй.', 'Rules, privacy and consent documents are DRAFTS — not yet legally reviewed or approved.')}
            </p>}
            {check('consentExample', extra?.enrollmentPolicies?.length ? t('Оролцогчийн дүрэм, аюулгүй ажиллагааны зааврыг уншиж зөвшөөрсөн', 'I accept the participant rules and safety guidance') : t('Оролцогчийн дүрэм, аюулгүй ажиллагааны төслийг уншиж зөвшөөрсөн', 'I accept the draft participant rules and safety guidance'))}
            {err('consentExample')}
            {check('privacyConsent', t('Нууцлалын мэдэгдлийг уншсан', 'I have read the privacy notice'))}
            {err('privacyConsent')}
            {check('crossBorderConsent', t('Мэдээлэл гадаадын дэд бүтцэд (Vercel, Supabase) боловсруулагдахыг ойлгож зөвшөөрсөн', 'I understand my data is processed on foreign infrastructure (Vercel, Supabase)'))}
            {err('crossBorderConsent')}
            <div className="border-t border-line pt-4">
              <p className="field-label">{t('Сонголтот зөвшөөрөл (хэзээ ч цуцалж болно)', 'Optional (withdraw any time)')}</p>
              <div className="mt-2 space-y-2">
                {check('mediaConsent', t('Эвентийн зураг, видеонд харагдахыг зөвшөөрнө', 'I agree to appear in event photos and video'))}
                {check('expoPermission', t('Багаа зөвшөөрвөл төслийг нийтийн Expo-д үзүүлж болно', 'Our project may appear in the public Expo if my team agrees'))}
              </div>
            </div>
          </Group>
        )}

        {step === last && (
          <Panel title={t('Илгээхээс өмнө нягтлаарай', 'Check before sending')}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Row k={t('Нэр', 'Name')} v={`${d.legalName} · ${user?.email}`} />
              <Row k={t('Нас', 'Age')} v={t(AGE_BANDS.find((x) => x.id === d.ageBand)?.range ?? '')} />
              <Row k={t('Сургууль', 'Study')} v={`${t(EDUCATION.find((x) => x.id === d.education)?.label ?? '')} · ${d.organization}${d.grade ? ` · ${d.grade}` : ''}`} />
              <Row k={t('Байршил', 'Location')} v={`${d.province}${d.city ? `, ${d.city}` : ''} · ${d.travel === 'local' ? t('Дарханд', 'Local') : t('Ирнэ', 'Travelling')}`} />
              <Row k={t('Ур чадвар', 'Skills')} v={d.skills.map((s) => t(SKILLS.find((x) => x.id === s)?.label ?? s)).join(', ')} />
              <Row k={t('Чиглэл', 'Track')} v={chosenTrack ? t(chosenTrack.name, chosenTrack.nameEn) : '—'} />
              <Row k={t('Хоол, хэмжээ', 'Food, size')} v={`${t(FOOD.find((x) => x.id === d.foodPreference)?.label ?? '')} · ${d.tshirtSize}`} />
              <Row k={t('Баг', 'Team')} v={`${d.teamPreference === 'have-team' ? t('Багтай', 'Has team') : d.teamPreference === 'solo' ? t('Ганцаараа', 'Solo') : t('Хайж байна', 'Looking')}${d.eventDayMatching ? ` · ${t('өдрийн тохируулга', 'day matching')}` : ''}`} />
              {minor && <Row k={t('Асран хамгаалагч', 'Guardian')} v={`${d.guardianName} (${d.guardianRelation}) · ${d.guardianEmail}`} />}
            </dl>
            <p className="mt-4 text-sm text-muted">{minor ? t('Илгээсний дараа асран хамгаалагчид холбоос очно. Суудлыг зөвшөөрөл баталгаажсаны дараа шалгана.', 'After sending, your guardian gets a link. Seats are checked after consent is verified.') : t('Суудал байвал шууд бүртгэгдэж QR тасалбар авна.', 'If seats remain you are registered at once and get a QR ticket.')}</p>
          </Panel>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-charcoal pt-5">
          {step > 0 ? <button type="button" className="btn btn-outline" onClick={() => move(step - 1)}>{t('Буцах', 'Back')}</button> : <span />}
          <span className="font-mono text-xs text-muted">{step + 1}/{steps.length}</span>
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !draftLoaded} data-busy={busy || undefined}>
            {step === last ? <><Send className="size-4" aria-hidden /> {t('Бүртгүүлэх', 'Register')}</> : t('Үргэлжлүүлэх', 'Continue')}
          </button>
        </div>
      </form>
    </Reveal>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="border-l-2 border-orange pl-3">
      <dt className="text-xs font-bold tracking-wide text-muted uppercase">{k}</dt>
      <dd className="mt-0.5 break-words font-semibold">{v || '—'}</dd>
    </div>
  );
}
