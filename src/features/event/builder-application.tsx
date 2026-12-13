'use client';
import { sound } from '@/components/motion/sound';
// Builder application, one question group per step (package `access`). Presentation only: the payload is the
// same one the server always accepted (`applicationInput` + `learner`), so capacity, the 8-per-school queue,
// waitlist, duplicate prevention and ticket rules stay entirely on the server. No project category here.
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { plans, sizes, skills } from '@/lib/darkhan';
import {
  AGE_ADULT, AGE_UNDER, REVIEW, builderPayload, builderSteps as steps, validateBuilderStep,
  type Answers, type BuilderForm, type BuilderPayload, type Errors,
} from './builder-application-rules';

function Choice({
  name,
  items,
  value,
  onPick,
  error,
  legend,
  hint,
}: {
  name: keyof Answers;
  items: readonly string[];
  value?: string;
  onPick: (v: string) => void;
  error?: string;
  legend: string;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? id + '-error' : hint ? id + '-hint' : undefined} aria-invalid={!!error} className="my-4 min-w-0">
      <legend className="font-semibold">{legend}</legend>
      {hint && <p id={id + '-hint'} className="text-sm">{hint}</p>}
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <label
            key={item}
            className={'!m-0 flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 ' + (value === item ? 'border-2 border-charcoal bg-paper' : 'border-line-strong')}
          >
            <input type="radio" name={name} value={item} checked={value === item} onChange={() => onPick(item)} className="size-5 accent-charcoal" />
            <span>{item}</span>
          </label>
        ))}
      </div>
      {error && <p id={id + '-error'} className="font-semibold text-danger">{error}</p>}
    </fieldset>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: (ids: { describedBy?: string }) => ReactNode }) {
  const id = useId();
  const describedBy = [hint ? id + '-hint' : '', error ? id + '-error' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label>
        {label}
        {children({ describedBy })}
      </label>
      {hint && <p id={id + '-hint'} className="!-mt-2 text-sm">{hint}</p>}
      {error && <p id={id + '-error'} className="!-mt-2 font-semibold text-danger">{error}</p>}
    </div>
  );
}

export function BuilderApplication({
  form,
  onSubmit,
  onMessage,
  mentorHref = '?apply=mentor',
}: {
  form: BuilderForm;
  onSubmit: (payload: BuilderPayload) => void;
  onMessage: (text: string) => void;
  mentorHref?: string;
}) {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [fromReview, setFromReview] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Errors>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const set = (key: keyof Answers, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const go = (next: number) => {
    setErrors({});
    onMessage('');
    sound(next > step ? 'next' : 'back');
    setStep(next);
    setReached((r) => Math.max(r, next));
    requestAnimationFrame(() => {
      heading.current?.focus();
      const nav = heading.current?.previousElementSibling;
      const stepLabel = nav?.querySelector('[aria-current="step"]');
      const list = nav?.querySelector('ol');
      if (stepLabel && list) list.scrollLeft += stepLabel.getBoundingClientRect().left - list.getBoundingClientRect().left;
    });
  };
  const next = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    if (step === REVIEW) {
      for (let s = 0; s < REVIEW; s++) {
        if (Object.keys(validateBuilderStep(s, answers, form.schools)).length) {
          onMessage('“' + steps[s] + '” алхмын мэдээллийг шалгана уу.');
          return go(s);
        }
      }
      const payload = builderPayload(answers, form.revision);
      if (!payload) return onMessage('Мэдээллээ дахин шалгана уу.');
      onSubmit(payload);
      return;
    }
    const found = validateBuilderStep(step, answers, form.schools);
    if (Object.keys(found).length) {
      setErrors(found);
      onMessage(Object.values(found)[0]!);
      const first = Object.keys(found)[0];
      requestAnimationFrame(() => formElement.querySelector<HTMLElement>('[name="' + first + '"]')?.focus());
      return;
    }
    if (fromReview) {
      setFromReview(false);
      return go(REVIEW);
    }
    go(step + 1);
  };
  const edit = (target: number) => {
    setFromReview(true);
    go(target);
  };
  const review: [string, string | undefined, number][] = [
    ['Нэр', answers.name, 0],
    ['Сургууль', answers.school, 0],
    ['Нас', answers.age, 0],
    ['Ур чадвар', answers.skill, 1],
    ['Танилцуулга', answers.intro, 2],
    ['Багийн сонголт', answers.plan, 3],
    ['Подволкны хэмжээ', answers.size, 4],
    ['Discord', answers.discord || 'Оруулаагүй', 4],
  ];
  const introLength = (answers.intro ?? '').trim().length;

  return (
    <div className="min-w-0">
      <nav aria-label="Бүртгэлийн алхмууд" className="mb-2">
        <progress aria-hidden className="h-1.5 w-full accent-orange" max={steps.length} value={step + 1} />
        <ol className="m-0 flex list-none gap-1 overflow-x-auto p-0 text-sm">
          {steps.map((label, i) => (
            <li key={label} className="shrink-0">
              {i <= reached && i !== step ? (
                <button type="button" className="!m-0 !min-h-11 !px-2 !py-1 underline" onClick={() => (i === REVIEW ? go(REVIEW) : edit(i))}>
                  {i + 1}. {label}
                </button>
              ) : (
                <span aria-current={i === step ? 'step' : undefined} className={'inline-flex min-h-11 items-center px-2 ' + (i === step ? 'rounded-md bg-charcoal text-paper' : 'opacity-60')}>
                  {i + 1}. {label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h2 ref={heading} tabIndex={-1} id="apply-step">
        {step + 1}/{steps.length} · {steps[step]}
      </h2>
      <form noValidate onSubmit={next} aria-labelledby="apply-step">
        {step === 0 && (
          <>
            <Field label="Нэр" error={errors.name}>
              {({ describedBy }) => (
                <input name="name" autoComplete="given-name" value={answers.name ?? ''} onChange={(e) => set('name', e.target.value)}
                  minLength={2} maxLength={80} required aria-invalid={!!errors.name} aria-describedby={describedBy} />
              )}
            </Field>
            <Field label="Сургууль" error={errors.school}
              hint="Дархан-Уул аймгийн ерөнхий боловсролын сургууль. Нэг сургуулиас хамгийн ихдээ 8 сурагч батлагдана; дараагийнх нь хүлээлгийн жагсаалтад орно.">
              {({ describedBy }) => form.schools.length ? (
                <select name="school" value={answers.school ?? ''} onChange={(e) => set('school', e.target.value)} required
                  aria-invalid={!!errors.school} aria-describedby={describedBy}>
                  <option value="">Батлагдсан жагсаалтаас сонгоно уу</option>
                  {form.schools.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : (
                <input name="school" value={answers.school ?? ''} onChange={(e) => set('school', e.target.value)} minLength={2} maxLength={80}
                  required aria-invalid={!!errors.school} aria-describedby={describedBy} />
              )}
            </Field>
            <Choice name="age" legend="Нас (арга хэмжээний өдөр)" items={[AGE_UNDER, AGE_ADULT]} value={answers.age}
              onPick={(v) => set('age', v)} error={errors.age} hint="Builder-ээр зөвхөн 18 нас хүрээгүй сурагч оролцоно." />
            {answers.age === AGE_ADULT && (
              <p className="notice">
                Насанд хүрсэн бол <a className="underline" href={mentorHref}>менторын хүсэлт</a> гаргана уу.
              </p>
            )}
          </>
        )}
        {step === 1 && (
          <Choice name="skill" legend="Миний үндсэн ур чадвар" items={skills} value={answers.skill} onPick={(v) => set('skill', v)}
            error={errors.skill} hint="Хамгийн сайн хийдэг зүйлээ сонгоно уу. Багийн бусад гишүүд өөр ур чадвартай байж болно." />
        )}
        {step === 2 && (
          <Field label="Өөрийн товч танилцуулга" error={errors.intro}
            hint={<span aria-live="polite">{introLength}/300 тэмдэгт · хамгийн багадаа 10. Утас, цахим хаяг бүү бичээрэй. Зөвхөн зохион байгуулагч хянана.</span>}>
            {({ describedBy }) => (
              <textarea name="intro" value={answers.intro ?? ''} onChange={(e) => set('intro', e.target.value)} minLength={10} maxLength={300}
                required placeholder="Та юу бүтээх сонирхолтой вэ?" aria-invalid={!!errors.intro} aria-describedby={describedBy} />
            )}
          </Field>
        )}
        {step === 3 && (
          <Choice name="plan" legend="Багаа хэрхэн бүрдүүлэх вэ?" items={plans} value={answers.plan} onPick={(v) => set('plan', v)}
            error={errors.plan} hint="Баг 1–4 хүнтэй. Багийн ахлагч баг үүсгэж, гишүүн бүр өөрөө нэгдэхийг баталгаажуулна. Төслийн чиглэлийг дараа нь сонгоно." />
        )}
        {step === 4 && (
          <>
            <Choice name="size" legend="Подволкны хэмжээ" items={sizes} value={answers.size} onPick={(v) => set('size', v)} error={errors.size} />
            <Field label="Discord нэр (заавал биш)" error={errors.discord} hint="Discord ашигладаггүй бол хоосон үлдээнэ үү. Нэрийг бусдад харуулахгүй.">
              {({ describedBy }) => (
                <input name="discord" autoComplete="off" value={answers.discord ?? ''} onChange={(e) => set('discord', e.target.value.trim())}
                  pattern="[A-Za-z0-9_.]{2,32}" aria-invalid={!!errors.discord} aria-describedby={describedBy} />
              )}
            </Field>
            <a className="link-underline" target="_blank" rel="noopener noreferrer" href="https://discord.gg/Eb2s3yFuVZ">
              Discord-д нэгдэх
            </a>
          </>
        )}
        {step === 5 && (
          <>
            <p className="notice">
              18 хүрээгүй оролцогчийн асран хамгаалагчийн бичгээр өгсөн зөвшөөрлийг сургуулиар дамжуулан шалгана. Зөвшөөрөл
              баталгаажаагүй бол суудал, тасалбар олгогдохгүй.
            </p>
            {form.policy && <p className="whitespace-pre-line">{form.policy}</p>}
            {form.policies.map((p) => (
              <details key={p.kind}>
                <summary>{p.titleMn}</summary>
                <div className="whitespace-pre-line">{p.bodyMn}</div>
              </details>
            ))}
            <label>
              <input type="checkbox" name="rules" checked={answers.rules === '1'} onChange={(e) => set('rules', e.target.checked ? '1' : '')}
                aria-invalid={!!errors.rules} /> Дүрэм, нууцлалын нөхцөлтэй танилцаж зөвшөөрлөө.
            </label>
            {errors.rules && <p className="font-semibold text-danger">{errors.rules}</p>}
            <label>
              <input type="checkbox" name="guardian" checked={answers.guardian === '1'} onChange={(e) => set('guardian', e.target.checked ? '1' : '')}
                aria-invalid={!!errors.guardian} /> Асран хамгаалагчийн бичгээр өгсөн зөвшөөрөл шаардлагатайг ойлгосон.
            </label>
            {errors.guardian && <p className="font-semibold text-danger">{errors.guardian}</p>}
          </>
        )}
        {step === REVIEW && (
          <>
            <p>Илгээхээс өмнө мэдээллээ шалгана уу. Засах бол тухайн мөрийн «Засах» товчийг дарна уу.</p>
            <dl className="m-0 grid gap-0">
              {review.map(([label, value, target]) => (
                <div key={label} className="flex flex-wrap items-start justify-between gap-2 border-t border-line-strong py-2">
                  <div className="min-w-0">
                    <dt className="text-sm">{label}</dt>
                    <dd className="m-0 font-semibold whitespace-pre-line">{value || '—'}</dd>
                  </div>
                  <button type="button" className="!m-0 shrink-0" onClick={() => edit(target)} aria-label={label + ' засах'}>
                    Засах
                  </button>
                </div>
              ))}
            </dl>
            <p className="text-sm">
              Хүсэлт илгээсний дараа дарааллын дугаар олгоно. Суудал зөвхөн хяналт, асран хамгаалагчийн зөвшөөрөл
              баталгаажсаны дараа батлагдана; суудал дүүрсэн бол хүлээлгийн жагсаалтад орно.
            </p>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {step > 0 && !fromReview && (
            <button type="button" className="secondary" onClick={() => go(step - 1)}>
              Буцах
            </button>
          )}
          {fromReview && (
            <button type="button" className="secondary" onClick={() => { setFromReview(false); go(REVIEW); }}>
              Нягтлах руу буцах
            </button>
          )}
          <button type="submit">{step === REVIEW ? 'Хүсэлт илгээх' : fromReview ? 'Хадгалаад нягтлах' : 'Дараах'}</button>
        </div>
      </form>
    </div>
  );
}
