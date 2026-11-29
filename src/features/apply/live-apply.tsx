'use client';

// Real application (live mode). Collects only what the event needs: no date of birth, phone,
// school name or ID. Under-18 applicants add a guardian contact, which an organizer verifies offline.
import { ArrowRight, CircleAlert, MailWarning, Send, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Reveal } from '@/components/motion/reveal';
import { cx, FieldError, Panel, StatusTag, trackSwatch } from '@/components/ui/primitives';
import { Stepper } from '@/components/ui/stepper';
import { useToast } from '@/components/ui/toast';
import { TicketCard } from '@/features/ticket/ticket-card';
import { A, type ApplicationForm } from '@/lib/demo/actions';
import { AFFILIATIONS, AGE_BANDS, CATEGORIES, EXPERIENCE, SKILLS } from '@/lib/demo/config';
import { currentApplicant } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { validateApplication } from '@/lib/demo/transitions';
import type { Applicant, Skill } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const BANNER: Record<string, { cls: string; title: L; text: L }> = {
  review: { cls: 'border-cobalt/40 bg-cobalt-soft text-cobalt-ink', title: l('Зөвшөөрөл шаардлагатай', 'Consent required'), text: l('Асран хамгаалагчийн зөвшөөрөл баталгаажмагц бүртгэлээ дуусгана уу. Одоогоор суудал хадгалаагүй.', 'Complete registration once guardian consent is verified. No seat is held.') },
  accepted: { cls: 'border-success/40 bg-success-soft text-success', title: l('Бүртгэл баталгаажсан', 'Registered'), text: l('Таны тасалбар бэлэн. Одоо багаа бүрдүүлээрэй.', 'Your ticket is ready. Build your team next.') },
  waitlist: { cls: 'border-warning/50 bg-warning-soft text-warning', title: l('Хүлээлгийн жагсаалтад', 'On the waitlist'), text: l('Суудал гарвал мэдэгдэнэ.', 'We will tell you if a seat opens.') },
  rejected: { cls: 'border-danger/40 bg-danger-soft text-danger', title: l('Энэ удаад хүлээн аваагүй', 'Not accepted this time'), text: l('Сонирхсонд баярлалаа.', 'Thank you for your interest.') },
};

export function LiveApply() {
  const { state, user, extra } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  if (!user) return null;

  if (me?.status === 'review' && extra?.applicationsOpen && (!extra.me?.guardianRequired || extra.me.guardianVerified || !extra.me.guardianRecorded)) {
    return <Form existing={me} guardianRecorded={extra.me?.guardianRecorded ?? false} />;
  }
  if (me) {
    const b = BANNER[me.status] ?? BANNER.review;
    return (
      <div className="anim-rise grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div role="status" className={cx('rounded-md border p-4', b.cls)}>
            <p className="font-bold">{t(b.title)}</p>
            <p className="mt-1 text-sm text-charcoal">{t(b.text)}</p>
            {extra?.me?.guardianRequired && !extra.me.guardianVerified && me.status === 'review' && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-charcoal">
                <ShieldCheck className="size-4" aria-hidden /> {t('Асран хамгаалагчийн зөвшөөрлийг зохион байгуулагч баталгаажуулна.', 'An organizer will verify guardian consent.')}
              </p>
            )}
          </div>
          {me.ticketToken && <TicketCard applicant={me} />}
        </div>
        {me.status === 'accepted' && (
          <Panel className="self-start lg:col-span-5" title={t('Дараагийн алхам', 'Next step')}>
            <Link href="/builder/team" className="btn btn-primary w-full">
              {t('Баг бүрдүүлэх', 'Build a team')} <ArrowRight className="size-4" aria-hidden />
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
        <p className="mt-3 text-lg font-bold">{t('Хакатоны бүртгэл хаалттай байна.', 'Applications are not open yet.')}</p>
        <p className="mt-1 text-sm text-muted">{t('Огноо, байршил, зөвшөөрөл баталгаажсаны дараа нээгдэнэ.', 'They open once the date, venue and approvals are confirmed.')}</p>
      </div>
    );
  if (!user.emailVerified)
    return (
      <Link href="/account" className="anim-rise flex max-w-xl items-center gap-3 rounded-lg border-2 border-warning bg-warning-soft p-5 font-semibold text-warning">
        <MailWarning className="size-6 shrink-0" aria-hidden />
        {t('Бүртгүүлэхийн өмнө имэйлээ баталгаажуулна уу.', 'Verify your email before applying.')}
        <ArrowRight className="ml-auto size-4" aria-hidden />
      </Link>
    );
  return <Form />;
}

type Draft = Omit<ApplicationForm, 'ageBand' | 'experience' | 'category' | 'affiliation' | 'teamPreference'> & { ageBand: string; experience: string; category: string; affiliation: string; teamPreference: string };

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

function Form({ existing, guardianRecorded = false }: { existing?: Applicant; guardianRecorded?: boolean }) {
  const { extra, user } = useDemo();
  const { act, notify } = useToast();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, L>>({});
  const [d, setD] = useState<Draft>({ displayName: user!.displayName, ageBand: existing?.ageBand ?? '', experience: existing?.experience ?? '', skills: existing?.skills ?? [], category: existing?.category ?? '', affiliation: existing?.affiliation ?? '', teamPreference: existing?.teamPreference ?? '', openToTeam: existing?.openToTeam ?? false, consentExample: false, guardianExample: guardianRecorded, guardianName: '', guardianContact: '' });
  const steps = ['Миний мэдээлэл', 'Ур чадвар', 'Чиглэл, баг', 'Зөвшөөрөл', 'Нягтлах'];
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
        if (!controller.signal.aborted) {
          if (payload.draft) setD((current) => ({ ...current, ...payload.draft,
            ...(lockedAgeBand && lockedCategory ? { ageBand: lockedAgeBand, category: lockedCategory } : {}) }));
          setDraftLoaded(true);
          setDraftStatus('ready');
        }
      }).catch(() => {
        if (!controller.signal.aborted) {
          setDraftLoaded(true);
          setDraftStatus('error');
        }
      });
    return () => controller.abort();
  }, [lockedAgeBand, lockedCategory]);
  function move(to: number) {
    setStep(to);
    setErrors({});
    requestAnimationFrame(() => heading.current?.focus());
  }
  useEffect(() => {
    const revision = draftRevision.current;
    if (!draftLoaded || !revision || busy) return;
    const timeout = setTimeout(() => {
      const { ageBand, affiliation, experience, category, teamPreference, skills, openToTeam } = d;
      draftQueue.current = draftQueue.current.then(async () => {
        try {
          const response = await fetch('/api/enrollment-draft', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ageBand, affiliation, experience, category, teamPreference, skills, openToTeam }),
          });
          if (draftRevision.current === revision) setDraftStatus(response.ok ? 'saved' : 'error');
        } catch {
          if (draftRevision.current === revision) setDraftStatus('error');
        }
      });
    }, 700);
    return () => clearTimeout(timeout);
  // Only save when answers change. Loading and in-flight status are purely presentational.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.ageBand, d.affiliation, d.experience, d.category, d.teamPreference, d.skills, d.openToTeam, draftLoaded, busy]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    if (k !== 'consentExample' && k !== 'guardianExample' && k !== 'guardianName' && k !== 'guardianContact' && k !== 'displayName') {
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

  const submit = async () => {
    const e = validateApplication(d as unknown as ApplicationForm, step === 4 ? undefined : step);
    if (step >= 3 && minor && !guardianRecorded && (d.guardianName ?? '').trim().length < 2) e.guardianName = l('Асран хамгаалагчийн нэрийг бичнэ үү.', 'Enter the guardian’s name.');
    if (step >= 3 && minor && !guardianRecorded && (d.guardianContact ?? '').trim().length < 5) e.guardianContact = l('Асран хамгаалагчийн утас эсвэл имэйлийг бичнэ үү.', 'Enter the guardian’s phone or email.');
    setErrors(e);
    if (Object.keys(e).length) {
      notify(l('Дутуу хэсгийг бөглөнө үү.', 'Fill in the missing parts.'), 'error');
      return;
    }
    if (step < 4) { move(step + 1); return; }
    setBusy(true);
    await act(A.submitApplication(d as unknown as ApplicationForm));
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
  const err = (k: string) => <FieldError id={`${k}-err`} message={errors[k] && t(errors[k])} />;
  const list = Object.values(errors);

  return (
    <Reveal>
      <form
        noValidate
        className="max-w-4xl"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="mb-5 rounded-lg border border-charcoal bg-paper p-4">
          <Stepper steps={steps} current={step} orientation="horizontal" onSelect={move} />
          <h2 ref={heading} tabIndex={-1} className="mt-3 font-display text-3xl font-black">{steps[step]}</h2>
          <p role="status" className="text-xs text-muted">{draftStatus === 'loading' ? 'Ноорог ачаалж байна…' : draftStatus === 'saving' ? 'Хадгалж байна…' : draftStatus === 'saved' ? 'Ноорог хадгалагдсан' : draftStatus === 'error' ? 'Ноорог хадгалалтыг шалгана уу.' : 'Үндсэн сонголтууд автоматаар хадгалагдана.'}</p>
        </div>
        {list.length > 0 && (
          <div role="alert" className="anim-shake mb-6 flex gap-3 rounded-md border border-danger/40 bg-danger-soft p-4 text-danger">
            <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <ul className="list-disc pl-4 text-sm font-medium">
              {list.map((e) => (
                <li key={e.en}>{t(e)}</li>
              ))}
            </ul>
          </div>
        )}

        {step === 0 && (<Group n="01" title={t('Та', 'You')}>
          <p className="text-lg font-bold">
            {user!.displayName} <span className="font-mono text-sm font-normal text-muted">{user!.email}</span>
          </p>
          <fieldset>
            <legend className="field-label">{t('Насны бүлэг', 'Age band')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">{AGE_BANDS.map((b) => radio('ageBand', b.id, t(b.range)))}</div>
            {err('ageBand')}
          </fieldset>
          <fieldset>
            <legend className="field-label">{t('Хаанаас оролцох вэ', 'Where are you joining from')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">{AFFILIATIONS.map((a) => radio('affiliation', a.id, t(a.label)))}</div>
            {err('affiliation')}
          </fieldset>
        </Group>)}

        {step === 1 && (<Group n="02" title={t('Ур чадвар', 'Skills')}>
          <fieldset>
            <legend className="field-label">{t('Туршлага', 'Experience')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">{EXPERIENCE.map((x) => radio('experience', x.id, t(x.label), t(x.hint)))}</div>
            {err('experience')}
          </fieldset>
          <fieldset>
            <legend className="field-label">
              {t('Ур чадвар', 'Skills')} <span className="font-mono text-xs font-normal text-muted">{d.skills.length}/4</span>
            </legend>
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
        </Group>)}

        {step === 2 && (<Group n="03" title={t('Чиглэл', 'Track')}>
          <fieldset>
            <legend className="sr-only">{t('Чиглэл', 'Track')}</legend>
            <div className="grid gap-2 md:grid-cols-3">
              {CATEGORIES.map((c) =>
                radio(
                  'category',
                  c.id,
                  <span className="flex items-center gap-2">
                    <span aria-hidden className={cx('size-2.5 rounded-[1px]', trackSwatch[c.id])} />
                    {c.mn}
                  </span>,
                  <>

                    <span className="mt-1 block font-mono text-xs">
                      {extra?.trackSeats.find((track) => track.id === c.id)?.used ?? 0}/{extra?.trackSeats.find((track) => track.id === c.id)?.capacity ?? 0}
                    </span>
                  </>,
                ),
              )}
            </div>
            {err('category')}
          </fieldset>
          <fieldset>
            <legend className="field-label">{t('Баг', 'Team')}</legend>
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              {radio('teamPreference', 'find-team', t('Баг хайж байна', 'Looking for a team'))}
              {radio('teamPreference', 'have-team', t('Багтай', 'Have a team'))}
              {radio('teamPreference', 'solo', t('Ганцаараа', 'Solo'), t('Дүрэм хүлээгдэж буй', 'Rules pending'))}
            </div>
            {err('teamPreference')}
          </fieldset>
          <label className="choice">
            <input type="checkbox" checked={d.openToTeam} onChange={(e) => set('openToTeam', e.target.checked)} />
            <span>
              <span className="font-semibold">{t('Багийн санал болголтод харагдахыг зөвшөөрнө', 'Show me in team suggestions')}</span>
              <span className="mt-0.5 block text-sm text-muted">{t('Зөвхөн ижил насны бүлэгт бүртгүүлсэн оролцогчдод.', 'Only to accepted participants in the same age band.')}</span>
            </span>
          </label>
        </Group>)}

        {step === 3 && (<Group n="04" title={t('Зөвшөөрөл', 'Consent')}>
          <p className="rounded-sm border border-dashed border-warning bg-warning-soft p-3 text-sm font-medium text-warning">
            {t('Дүрэм, зөвшөөрлийн бичиг баримт төслийн шатанд (DRAFT) — хууль зүйн хяналт хийгдээгүй.', 'Rules and consent documents are drafts — not yet legally reviewed.')}
          </p>
          <label className="choice">
            <input type="checkbox" checked={d.consentExample} onChange={(e) => set('consentExample', e.target.checked)} aria-invalid={!!errors.consentExample} />
            <span className="font-semibold">{t('Оролцогчийн дүрэм, аюулгүй ажиллагааны төслийг уншиж зөвшөөрсөн', 'I have read and accept the draft participant rules and safety guidance')}</span>
          </label>
          {err('consentExample')}
          {minor && !guardianRecorded && (
            <div className="anim-rise space-y-4 rounded-md border border-charcoal p-4">
              <p className="flex items-center gap-2 font-bold">
                <ShieldCheck className="size-5 text-cobalt" aria-hidden /> {t('18-аас доош — асран хамгаалагч', 'Under 18 — guardian')}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="guardianName" className="field-label text-sm">
                    {t('Асран хамгаалагчийн нэр', 'Guardian name')}
                  </label>
                  <input id="guardianName" className="input mt-1" maxLength={80} value={d.guardianName} onChange={(e) => set('guardianName', e.target.value)} aria-invalid={!!errors.guardianName} />
                  {err('guardianName')}
                </div>
                <div>
                  <label htmlFor="guardianContact" className="field-label text-sm">
                    {t('Утас эсвэл имэйл', 'Phone or email')}
                  </label>
                  <input id="guardianContact" className="input mt-1" maxLength={120} value={d.guardianContact} onChange={(e) => set('guardianContact', e.target.value)} aria-invalid={!!errors.guardianContact} />
                  {err('guardianContact')}
                </div>
              </div>
              <label className="choice">
                <input type="checkbox" checked={d.guardianExample} onChange={(e) => set('guardianExample', e.target.checked)} aria-invalid={!!errors.guardianExample} />
                <span className="font-semibold">{t('Асран хамгаалагч маань оролцохыг зөвшөөрсөн', 'My guardian agrees to my participation')}</span>
              </label>
              {err('guardianExample')}
              <p className="text-xs text-muted">{t('Зохион байгуулагч асран хамгаалагчтай холбогдож баталгаажуулсны дараа бүртгэлээ дуусгана. Холбоо барих мэдээллийг зөвхөн зохион байгуулагч харна.', 'You are accepted only after an organizer confirms with your guardian. Only organizers can see the contact.')}</p>
            </div>
          )}
        </Group>)}

        {step === 4 && <Panel title="Илгээхээс өмнө нягтлаарай">
          <dl className="grid gap-2 text-sm">
            <div><dt className="font-bold">Нэр, имэйл</dt><dd className="break-words">{user?.displayName} · {user?.email}</dd></div>
            <div><dt className="font-bold">Нас, харьяалал</dt><dd>{t(AGE_BANDS.find((item) => item.id === d.ageBand)?.range ?? '')} · {t(AFFILIATIONS.find((item) => item.id === d.affiliation)?.label ?? '')}</dd></div>
            <div><dt className="font-bold">Туршлага, ур чадвар</dt><dd>{t(EXPERIENCE.find((item) => item.id === d.experience)?.label ?? '')} · {d.skills.map((skill) => t(SKILLS.find((item) => item.id === skill)?.label ?? skill)).join(', ')}</dd></div>
            <div><dt className="font-bold">Чиглэл</dt><dd>{CATEGORIES.find((item) => item.id === d.category)?.mn}</dd></div>
            <div><dt className="font-bold">Багийн сонголт</dt><dd>{d.teamPreference === 'have-team' ? 'Багтай' : d.teamPreference === 'solo' ? 'Ганцаараа' : 'Баг хайж байна'}</dd></div>
          </dl>
        </Panel>}
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-charcoal pt-5">
          {step > 0 ? <button type="button" className="btn btn-outline" onClick={() => move(step - 1)}>Буцах</button> : <span />}
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !draftLoaded} data-busy={busy || undefined}>
            {step === 4 ? <><Send className="size-4" aria-hidden /> Бүртгүүлэх</> : 'Үргэлжлүүлэх'}
          </button>
        </div>
      </form>
    </Reveal>
  );
}
