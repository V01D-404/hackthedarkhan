'use client';

import { LIVE } from '@/lib/app-mode';
import { LiveApply } from './live-apply';
import { AnonymousApply } from './anonymous-apply';
import { ArrowLeft, ArrowRight, CircleAlert, Info, Send, Sparkles, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Button, ButtonLink, cx, DemoTag, FieldError, Panel, SkillTag, StatusTag, trackSwatch } from '@/components/ui/primitives';
import { Stepper } from '@/components/ui/stepper';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { AFFILIATIONS, AGE_BANDS, CATEGORIES, categorySub, EXPERIENCE, PRESET_NAMES, SKILLS, skillLabel } from '@/lib/demo/config';
import { categorySeatsUsed, currentApplicant } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';
import { validateApplication, type ApplicationInput } from '@/lib/demo/transitions';

import type { Skill } from '@/lib/demo/types';
import { TicketCard } from '@/features/ticket/ticket-card';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const STEPS: L[] = [l('Профайл', 'Profile'), l('Ур чадвар', 'Skills'), l('Чиглэл ба баг', 'Track and team'), l('Хянах ба илгээх', 'Review and send')];

const EMPTY = {
  displayName: '',
  ageBand: '',
  experience: '',
  skills: [] as Skill[],
  category: '',
  affiliation: '',
  teamPreference: '',
  openToTeam: true,
  consentExample: false,
  guardianExample: false,
};
type Draft = typeof EMPTY;

const PRESET: Draft = {
  displayName: 'Builder A',
  ageBand: 'Youth',
  experience: 'some',
  skills: ['Frontend', 'Design'],
  category: 'digital',
  affiliation: 'school',
  teamPreference: 'find-team',
  openToTeam: true,
  consentExample: false,
  guardianExample: false,
};

function Fieldset({ legend, hint, error, id, children }: { legend: ReactNode; hint?: ReactNode; error?: ReactNode; id: string; children: ReactNode }) {
  return (
    <fieldset aria-describedby={cx(!!hint && `${id}-hint`, !!error && `${id}-err`) || undefined} aria-invalid={!!error || undefined} className="min-w-0">
      <legend className="field-label">{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="field-hint mt-0.5">
          {hint}
        </p>
      )}
      <div className="mt-3">{children}</div>
      <FieldError id={`${id}-err`} message={error} />
    </fieldset>
  );
}

export function ApplyFlow() {
  const { state, extra, user } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  const withoutPersonalData = LIVE && extra?.lifecycle === 'INTERNAL_TESTING' && !extra.applicationsOpen && !me;
  return (
    <>
      <PageHeader
        eyebrow={LIVE ? t('Оролцогч', 'Participant') : t('Өргөдөл гаргагч', 'Applicant')}
        status={<DemoTag />}
        title={LIVE ? t('Хакатоны бүртгэл', 'Event registration') : t('Бүртгэлийн загвар', 'Application mock-up')}
        lede={withoutPersonalData ? t('Нэр, имэйл, утас, сургууль асуухгүй. Оролцох хүсэлтээ илгээгээд дараа нь багийн ур чадвараа сонгоорой.', 'No name, email, phone, or school is requested. Send a participation request, then choose your team skills.') : LIVE ? t('Эвентэд зайлшгүй хэрэгтэй мэдээллийг л асууна. Төрсөн огноо, регистрийн дугаар асуухгүй. Эрүүл мэнд, яаралтай холбоо барих мэдээлэл хязгаарлагдмал хадгалагдана.', 'Only what the event needs. No date of birth or ID number. Health and emergency details are stored with restricted access.') : t('Бодит бүртгэл биш. Нэр, утас, имэйл, сургуулийн нэр зэрэг хувийн мэдээлэл огт асуухгүй — зөвхөн бэлэн зохиомол сонголтууд.', 'Not a real registration. It never asks for personal data such as name, phone, email or school name — only preset fictional choices.')}
      />
      <StoreGate>{withoutPersonalData ? <AnonymousApply /> : LIVE ? user ? <LiveApply /> : <ButtonLink href="/login?next=%2Fapply" variant="primary">{t('Нэвтэрч үргэлжлүүлэх', 'Sign in to continue')}</ButtonLink> : me ? <ApplyResult /> : <ApplyForm />}</StoreGate>
    </>
  );
}

function ApplyResult() {
  const { state } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state)!;
  return (
    <div className="anim-rise grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <div role="status" className="mb-5 rounded-md border border-success/40 bg-success-soft p-4 text-success">
          <p className="font-bold">
            {me.status === 'accepted'
              ? t('Өргөдөл илгээгдлээ — жишээ хүлээн авалт (DEMO)', 'Application sent — example acceptance (DEMO)')
              : t('Өргөдөл илгээгдлээ — хүлээлгийн жагсаалт (DEMO)', 'Application sent — waitlist (DEMO)')}
          </p>
          <p className="mt-1 text-sm">{t('Бодит системд зохион байгуулагч өргөдлийг хянаж, багтаамж, насны бүлгийн дүрмийн дагуу шийднэ.', 'In a real system organizers review each application and decide by capacity and age-band rules.')}</p>
        </div>
        <TicketCard applicant={me} />
      </div>
      <Panel className="self-start lg:col-span-5" title={t('Дараагийн алхам', 'Next steps')} eyebrow={t('Builder аялал', 'Builder journey')}>
        <ol className="space-y-3">
          <li className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-orange font-mono text-sm font-bold">2</span>
            <div className="flex-1">
              <p className="font-semibold">{t('Баг бүрдүүлэх', 'Build a team')}</p>
              <p className="text-sm text-muted">{t('Ур чадвараа нөхөх, ижил насны бүлгийн builder-үүдийг сайн дураар урина.', 'Invite builders from the same age band whose skills complement yours — they opt in.')}</p>
              <ButtonLink href="/builder/team" variant="primary" size="sm" className="mt-3">
                <Users className="size-4" aria-hidden /> {t('Баг бүрдүүлэх', 'Build a team')}
              </ButtonLink>
            </div>
          </li>
          <li className="flex items-start gap-3 border-t border-line pt-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-sm border-2 border-line-strong font-mono text-sm font-bold text-muted">3</span>
            <div>
              <p className="font-semibold">{t('QR check-in (эвентийн өдөр)', 'QR check-in (event day)')}</p>
              <p className="text-sm text-muted">{t('Crew энэ тасалбарын токеныг уншуулна.', 'The crew scans this ticket’s token.')}</p>
            </div>
          </li>
        </ol>
        <div className="mt-5 border-t border-line pt-4">
          <Link className="text-sm font-semibold underline underline-offset-4" href="/builder">
            {t('Builder самбар руу →', 'To the builder dashboard →')}
          </Link>
        </div>
      </Panel>
    </div>
  );
}

function ApplyForm() {
  const { state } = useDemo();
  const { act, notify } = useToast();
  const { t } = useLang();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, L>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setErrors((e) => {
      const n = { ...e };
      delete n[k];
      return n;
    });
  };
  const toggleSkill = (s: Skill) => set('skills', d.skills.includes(s) ? d.skills.filter((x) => x !== s) : [...d.skills, s]);

  const next = () => {
    const e = validateApplication(d as unknown as ApplicationInput, step);
    setErrors(e);
    if (Object.keys(e).length) {
      notify(l('Энэ алхамд дутуу эсвэл буруу хэсэг байна.', 'This step has missing or invalid parts.'), 'error');
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };
  const back = () => {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
  };
  const submit = () => {
    const e = validateApplication(d as unknown as ApplicationInput);
    setErrors(e);
    if (Object.keys(e).length) {
      notify(l('Илгээхийн өмнө дутуу хэсгийг бөглөнө үү.', 'Fill in the missing parts before sending.'), 'error');
      return;
    }
    act(A.submitApplication(d as unknown as ApplicationInput));
  };

  const radio = (name: string, value: string, checked: boolean, onChange: () => void, title: ReactNode, sub?: ReactNode, extra?: ReactNode) => (
    <label key={value} className="choice">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 font-semibold">
          {title}
          {extra}
        </span>
        {sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}
      </span>
    </label>
  );

  const errorList = Object.values(errors);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Overview 3/12 */}
      <aside className="lg:col-span-3">
        <div className="space-y-5 lg:sticky lg:top-[136px]">
          <Stepper steps={STEPS.map((x) => t(x))} current={step} onSelect={(i) => setStep(i)} />
          <p className="text-sm font-semibold lg:hidden">
            {t('Алхам', 'Step')} {step + 1}/{STEPS.length}: {t(STEPS[step])}
          </p>
          <div className="hidden rounded-md border border-line bg-paper p-4 text-sm leading-6 text-muted lg:block">
            <p className="flex items-center gap-2 font-semibold text-charcoal">
              <Info className="size-4 text-cobalt" aria-hidden /> {t('Хувийн мэдээлэлгүй', 'No personal data')}
            </p>
            <p className="mt-1">{t('Энэ загвар нэр, холбоо барих хаяг, төрсөн огноо асуухгүй. Бүх сонголт зохиомол.', 'This mock-up never asks for a name, contact details or date of birth. Every choice is fictional.')}</p>
          </div>
        </div>
      </aside>

      {/* Form 9/12 */}
      <div className="lg:col-span-9">
        <div className="rounded-lg border border-line bg-paper">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold outline-none">
              {step + 1}. {t(STEPS[step])}
            </h2>
            {step === 0 && (
              <Button variant="cobalt" size="sm" onClick={() => { setD(PRESET); setErrors({}); notify(l('Builder A жишээ профайлаар бөглөлөө.', 'Filled in with the Builder A example profile.'), 'info'); }}>
                <Sparkles className="size-4" aria-hidden /> {t('Жишээгээр бөглөх', 'Fill with example')}
              </Button>
            )}
          </div>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (step < STEPS.length - 1) next();
              else submit();
            }}
            className="space-y-8 px-5 py-6 sm:px-6"
          >
            {errorList.length > 0 && (
              <div role="alert" className="flex gap-3 rounded-md border border-danger/40 bg-danger-soft p-4 text-danger">
                <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <p className="font-bold">{t(`${errorList.length} зүйлийг засна уу`, `Please fix ${errorList.length} ${errorList.length === 1 ? 'item' : 'items'}`)}</p>
                  <ul className="mt-1 list-disc pl-5 text-sm">
                    {errorList.map((e) => (
                      <li key={e.en}>{t(e)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {step === 0 && (
              <>
                {/* Proximity: identity choices grouped together, separated from skills/category */}
                <Fieldset id="displayName" legend={t('Жишээ нэр', 'Example name')} hint={t('Бодит нэр биш — demo-д зориулсан бэлэн шошго.', 'Not a real name — a preset label for the demo.')} error={errors.displayName && t(errors.displayName)}>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {PRESET_NAMES.map((n) => radio('displayName', n, d.displayName === n, () => set('displayName', n), n, n === 'Builder A' ? t('Аяллын үндсэн жишээ', 'Main tour example') : t('Нэмэлт жишээ', 'Extra example')))}
                  </div>
                </Fieldset>
                <Fieldset id="ageBand" legend={t('Насны бүлэг', 'Age band')} hint={t('Насны бүлгийн дүрэм батлагдаагүй — санал болгож буй ангилал.', 'Age-band rules are not approved — these are proposed groups.')} error={errors.ageBand && t(errors.ageBand)}>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {AGE_BANDS.map((b) => radio('ageBand', b.id, d.ageBand === b.id, () => set('ageBand', b.id), b.label, t(b.range)))}
                  </div>
                </Fieldset>
                <Fieldset id="affiliation" legend={t('Хаанаас оролцох вэ', 'Where are you joining from')} hint={t('Нэгтгэсэн ангилал — сургуулийн нэр асуухгүй.', 'Grouped categories — no school name is asked.')} error={errors.affiliation && t(errors.affiliation)}>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {AFFILIATIONS.map((a) => radio('affiliation', a.id, d.affiliation === a.id, () => set('affiliation', a.id), t(a.label)))}
                  </div>
                </Fieldset>
              </>
            )}

            {step === 1 && (
              <>
                <Fieldset id="experience" legend={t('Туршлага', 'Experience')} hint={t('Туршлага шаардахгүй — зөвхөн баг бүрдүүлэхэд туслана.', 'No experience required — it only helps with team building.')} error={errors.experience && t(errors.experience)}>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {EXPERIENCE.map((x) => radio('experience', x.id, d.experience === x.id, () => set('experience', x.id), t(x.label), t(x.hint)))}
                  </div>
                </Fieldset>
                <Fieldset id="skills" legend={t('Ур чадвар', 'Skills')} hint={t(`1–4 сонгоно уу · сонгосон: ${d.skills.length}/4`, `Choose 1–4 · selected: ${d.skills.length}/4`)} error={errors.skills && t(errors.skills)}>
                  <div className="flex flex-wrap gap-2">
                    {SKILLS.map((s) => {
                      const on = d.skills.includes(s.id);
                      const disabled = !on && d.skills.length >= 4;
                      return (
                        <label key={s.id} className={cx('inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-cobalt', on ? 'border-charcoal bg-charcoal text-paper' : 'border-line-strong bg-white hover:border-charcoal', disabled && 'cursor-not-allowed opacity-45')}>
                          <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => toggleSkill(s.id)} />
                          <span aria-hidden className={cx('size-2 rounded-[1px]', on ? 'bg-orange' : 'bg-line-strong')} />
                          {t(s.label)}
                        </label>
                      );
                    })}
                  </div>
                </Fieldset>
              </>
            )}

            {step === 2 && (
              <>
                <Fieldset id="category" legend={t('Чиглэл', 'Track')} hint={t('Санал болгож буй суудал — DEMO төлвөөс тооцоолсон.', 'Proposed seats — computed from the DEMO state.')} error={errors.category && t(errors.category)}>
                  <div className="grid gap-2 md:grid-cols-3">
                    {CATEGORIES.map((c) => {
                      const used = categorySeatsUsed(state, c.id);
                      return radio(
                        'category',
                        c.id,
                        d.category === c.id,
                        () => set('category', c.id),
                        <span className="flex items-center gap-2">
                          <span aria-hidden className={cx('size-2.5 rounded-[1px]', trackSwatch[c.id])} />
                          {c.name}
                        </span>,
                        <>
                          {t(categorySub(c))}
                          <span className="mt-1 block font-mono text-xs">
                            {used}/{c.proposedSeats} {t('суудал (санал)', 'seats (proposed)')}
                          </span>
                        </>,
                      );
                    })}
                  </div>
                </Fieldset>
                <Fieldset id="teamPreference" legend={t('Баг', 'Team')} hint={t('Баг хамгийн ихдээ 4 хүн. Автоматаар хуваарилахгүй.', 'Teams have at most 4 people. Nobody is assigned automatically.')} error={errors.teamPreference && t(errors.teamPreference)}>
                  <div className="grid gap-2 md:grid-cols-3">
                    {radio('teamPreference', 'find-team', d.teamPreference === 'find-team', () => set('teamPreference', 'find-team'), t('Баг хайж байна', 'Looking for a team'), t('Санал болголт авна', 'Get suggestions'))}
                    {radio('teamPreference', 'have-team', d.teamPreference === 'have-team', () => set('teamPreference', 'have-team'), t('Багтай', 'Have a team'), t('Багтайгаа хамт ирнэ', 'Coming with my team'))}
                    {radio('teamPreference', 'solo', d.teamPreference === 'solo', () => set('teamPreference', 'solo'), t('Ганцаараа', 'Solo'), t('Дүрмээр батлагдах эсэх хүлээгдэж буй', 'Pending a rules decision'), <StatusTag tone="pending">Pending</StatusTag>)}
                  </div>
                </Fieldset>
                <label className="choice">
                  <input type="checkbox" checked={d.openToTeam} onChange={(e) => set('openToTeam', e.target.checked)} />
                  <span>
                    <span className="font-semibold">{t('Багийн санал болголтод харагдахыг зөвшөөрнө (opt-in)', 'Show me in team suggestions (opt-in)')}</span>
                    <span className="mt-0.5 block text-sm text-muted">{t('Зөвхөн ижил насны бүлгийн builder-үүдэд харагдана. Хэзээ ч цуцалж болно.', 'Only visible to builders in the same age band. You can withdraw any time.')}</span>
                  </span>
                </label>
              </>
            )}

            {step === 3 && (
              <>
                <dl className="grid gap-x-6 gap-y-4 rounded-md border border-line bg-white p-5 sm:grid-cols-2">
                  {[
                    [t('Жишээ нэр', 'Example name'), d.displayName],
                    [t('Насны бүлэг', 'Age band'), d.ageBand],
                    [t('Хаанаас', 'From'), t(AFFILIATIONS.find((a) => a.id === d.affiliation)?.label ?? '')],
                    [t('Туршлага', 'Experience'), t(EXPERIENCE.find((x) => x.id === d.experience)?.label ?? '')],
                    [t('Чиглэл', 'Track'), CATEGORIES.find((c) => c.id === d.category)?.name],
                    [t('Баг', 'Team'), d.teamPreference === 'find-team' ? t('Баг хайж байна', 'Looking for a team') : d.teamPreference === 'have-team' ? t('Багтай', 'Have a team') : t('Ганцаараа (pending)', 'Solo (pending)')],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="eyebrow text-muted">{k}</dt>
                      <dd className="mt-0.5 font-semibold">{v || '—'}</dd>
                    </div>
                  ))}
                  <div className="sm:col-span-2">
                    <dt className="eyebrow text-muted">{t('Ур чадвар', 'Skills')}</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {d.skills.map((s) => (
                        <SkillTag key={s} skill={s} />
                      ))}
                      <span className="sr-only">{d.skills.map((s) => t(skillLabel(s))).join(', ')}</span>
                    </dd>
                  </div>
                </dl>
                <div className="space-y-3">
                  <p className="field-label">{t('Жишээ зөвшөөрөл', 'Example consents')}</p>
                  <p className="field-hint -mt-2">{t('Хууль ёсны хүчингүй, гарын үсэг цуглуулахгүй. Бодит журам насанд хүрсэн хариуцагчидтай батлагдана.', 'Not legally binding; no signatures are collected. The real procedure will be approved with responsible adults.')}</p>
                  <label className="choice">
                    <input type="checkbox" checked={d.consentExample} onChange={(e) => set('consentExample', e.target.checked)} aria-invalid={!!errors.consentExample} aria-describedby={errors.consentExample ? 'consent-err' : undefined} />
                    <span>
                      <span className="font-semibold">{t('Оролцогчийн дүрэм, аюулгүй ажиллагааны жишээг уншсан', 'I have read the example participant rules and safety guidance')}</span>
                      <span className="mt-0.5 block text-sm text-muted">{t('Жишээ тэмдэглэгээ.', 'Example tick box.')}</span>
                    </span>
                  </label>
                  <FieldError id="consent-err" message={errors.consentExample && t(errors.consentExample)} />
                  {d.ageBand !== 'Open' && (
                    <>
                      <label className="choice">
                        <input type="checkbox" checked={d.guardianExample} onChange={(e) => set('guardianExample', e.target.checked)} aria-invalid={!!errors.guardianExample} aria-describedby={errors.guardianExample ? 'guardian-err' : undefined} />
                        <span>
                          <span className="font-semibold">{t('Асран хамгаалагчийн зөвшөөрлийн жишээ', 'Example guardian consent')}</span>
                          <span className="mt-0.5 block text-sm text-muted">{t('18-аас доош насны оролцогчид бодит системд асран хамгаалагчийн баталгаажсан зөвшөөрөл шаардлагатай. Энд зөвхөн жишээ.', 'In a real system, under-18 participants need verified guardian consent. This is only an example.')}</span>
                        </span>
                      </label>
                      <FieldError id="guardian-err" message={errors.guardianExample && t(errors.guardianExample)} />
                    </>
                  )}
                </div>
              </>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="ghost" onClick={back} disabled={step === 0}>
                <ArrowLeft className="size-4" aria-hidden /> {t('Буцах', 'Back')}
              </Button>
              {step < STEPS.length - 1 ? (
                <button type="submit" className="btn btn-primary">
                  {t('Үргэлжлүүлэх', 'Continue')} <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : (
                <button type="submit" className="btn btn-primary btn-lg">
                  <Send className="size-4" aria-hidden /> {t('DEMO өргөдөл илгээх', 'Send DEMO application')}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
