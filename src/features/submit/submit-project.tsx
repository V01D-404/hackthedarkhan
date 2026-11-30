'use client';

import { LIVE } from '@/lib/app-mode';
import { EvidenceUpload } from './evidence-upload';
import { CheckCircle2, Code2, FileText, Gavel, Hammer, Layers, Lock, Plus, Save, Send, Unlock, Users, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Button, ButtonLink, cx, DemoTag, EmptyState, FieldError, Panel, StatusTag, TrackTag, trackSwatch } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { CATEGORIES } from '@/lib/demo/config';
import { byId, currentApplicant, projectOfTeam, teamOf } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';
import { validateProject } from '@/lib/demo/transitions';

import type { AiUse, CategoryId, Project, ProjectDraft, ProjectKind } from '@/lib/demo/types';
import { l, pick, type L, type Lang } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const blank = (category: CategoryId): ProjectDraft => ({
  title: '',
  category,
  kind: 'software',
  problem: '',
  solution: '',
  evidence: '',
  repoUrl: '',
  demoUrl: '',
  mockFiles: [],
  aiUse: 'none',
  aiDetail: '',
  priorWork: false,
  priorWorkDetail: '',
});

type Example = Omit<ProjectDraft, 'title' | 'problem' | 'solution' | 'evidence' | 'aiDetail' | 'mockFiles'> & {
  title: L;
  problem: L;
  solution: L;
  evidence: L;
  aiDetail: L;
  mockFiles: L[];
};

const EXAMPLES: Record<'software' | 'physical', Example> = {
  software: {
    title: l('Сургуулийн автобусны мэдээлэгч', 'School bus tracker'),
    category: 'digital',
    kind: 'software',
    problem: l('Сурагчид сургуулийн автобус хэзээ ирэхийг мэдэхгүй, хүйтэнд удаан хүлээдэг.', 'Students do not know when the school bus will arrive and wait a long time in the cold.'),
    solution: l('Жолооч нэг товчлуураар байршлаа шинэчилдэг, сурагчид вэбээр хардаг энгийн самбар.', 'A simple board: the driver updates the location with one button and students check it on the web.'),
    evidence: l(
      'Ажиллаж буй прототипын дэлгэцийн бичлэг, 4 хүний туршилтын тэмдэглэл, мэдэгдэж буй хязгаарлалт.',
      'A screen recording of the working prototype, notes from a 4-person test, known limitations.',
    ),
    repoUrl: 'https://example.org/demo/school-bus',
    demoUrl: '',
    mockFiles: [],
    aiUse: 'assist',
    aiDetail: l('Алдааны мэдээллийг тайлбарлуулахад AI туслах ашигласан.', 'Used an AI assistant to explain error messages.'),
    priorWork: false,
    priorWorkDetail: '',
  },
  physical: {
    title: l('Хүйтний дохиолол бүхий бээлий', 'Cold-alarm glove'),
    category: 'engineering',
    kind: 'physical',
    problem: l('Өвлийн хүйтэнд гадаа ажилладаг хүмүүс хөлдөлтийн эрсдэлийг оройтож мэддэг.', 'People who work outdoors in winter notice the risk of frostbite too late.'),
    solution: l('Температур мэдрэгч, жижиг чичиргээт дохиотой бээлийн аюулгүй загвар.', 'A safe glove model with a temperature sensor and a small vibration alert.'),
    evidence: l('Картон, даавуун загвар, мэдрэгчийн 3 туршилтын хэмжилт, хэлхээний гар зураг.', 'A cardboard and fabric model, measurements from 3 sensor tests, a hand-drawn circuit diagram.'),
    repoUrl: '',
    demoUrl: '',
    mockFiles: [l('beelii-prototype.jpg (жишээ нэр)', 'beelii-prototype.jpg (example name)')],
    aiUse: 'none',
    aiDetail: l('', ''),
    priorWork: false,
    priorWorkDetail: '',
  },
};

/** An example is filled in the current UI language — after that it is the presenter's own text. */
const exampleDraft = (e: Example, lang: Lang): ProjectDraft => ({
  ...e,
  title: e.title[lang],
  problem: e.problem[lang],
  solution: e.solution[lang],
  evidence: e.evidence[lang],
  aiDetail: e.aiDetail[lang],
  mockFiles: e.mockFiles.map((f) => f[lang]),
});

/** A stored project (seed text may be bilingual) as an editable draft in the current language. */
const toDraft = (p: Project, lang: Lang): ProjectDraft => ({
  title: pick(p.title, lang),
  category: p.category,
  kind: p.kind,
  problem: pick(p.problem, lang),
  solution: pick(p.solution, lang),
  evidence: pick(p.evidence, lang),
  repoUrl: p.repoUrl,
  demoUrl: p.demoUrl,
  mockFiles: p.mockFiles.map((f) => pick(f, lang)),
  aiUse: p.aiUse,
  aiDetail: pick(p.aiDetail, lang),
  priorWork: p.priorWork,
  priorWorkDetail: pick(p.priorWorkDetail, lang),
  expoConsent: p.expoConsent,
  innovation: p.innovation ?? '',
  videoUrl: p.videoUrl ?? '',
  aiReviewConsent: p.aiReviewConsent ?? false,
});

const KIND_OPTS: { id: ProjectKind; label: L; hint: L; icon: typeof Code2 }[] = [
  { id: 'software', label: l('Програм хангамж', 'Software'), hint: l('Код/демо холбоос (жишээ) шаардлагатай', 'Needs a code/demo link (example)'), icon: Code2 },
  { id: 'physical', label: l('Биет прототип', 'Physical prototype'), hint: l('Код, GitHub шаардахгүй', 'No code or GitHub needed'), icon: Hammer },
  { id: 'hybrid', label: l('Холимог', 'Hybrid'), hint: l('Код + биет хэсэг', 'Code + a physical part'), icon: Layers },
];

const AI_OPTS: { id: AiUse; label: L }[] = [
  { id: 'none', label: l('Ашиглаагүй', 'Not used') },
  { id: 'assist', label: l('Туслах байдлаар', 'As an assistant') },
  { id: 'significant', label: l('Их хэмжээгээр', 'Significantly') },
];

export function SubmitProject() {
  const { state } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  const team = teamOf(state, me);
  return (
    <>
      <PageHeader
        eyebrow={t('Builder · Илгээлт', 'Builder · Submission')}
        status={<DemoTag />}
        title={t('Төсөл илгээх', 'Submit a project')}
        lede={t('Код ч, биет прототип ч адил эрхтэй. Файл байршуулахгүй — зөвхөн нотолгооны тайлбар, жишээ холбоос, файлын нэр.', 'Code and physical prototypes have equal standing. Nothing is uploaded — only an evidence description, example links and file names.')}
      />
      <StoreGate>
        <DeadlineBar />
        {!me ? (
          <EmptyState icon={<FileText />} title={LIVE ? t('Эхлээд хакатонд бүртгүүлнэ үү', 'Apply to the hackathon first') : t('Эхлээд бүртгэлийн загвар бөглөнө үү', 'Fill in the application mock-up first')} action={<ButtonLink href="/apply" variant="primary">{LIVE ? t('Хакатоны бүртгэл', 'Event registration') : t('Бүртгэлийн загвар', 'Application mock-up')}</ButtonLink>} />
        ) : !team ? (
          <EmptyState
            icon={<Users />}
            title={t('Төсөл илгээхийн тулд багтай байх хэрэгтэй', 'You need a team to submit a project')}
            action={
              <ButtonLink href="/builder/team" variant="primary">
                {t('Баг бүрдүүлэх', 'Build a team')}
              </ButtonLink>
            }
          >
            {t('Ганцаараа оролцох эсэх нь эцсийн дүрмээр шийдэгдэнэ (pending).', 'Whether solo entries are allowed is decided in the final rules (pending).')}
          </EmptyState>
        ) : (
          <SubmitForm key={projectOfTeam(state, team.id)?.id ?? 'new'} />
        )}
      </StoreGate>
    </>
  );
}

function DeadlineBar() {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const locked = state.submissionsLocked;
  return (
    <div className={cx('mb-6 flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between', locked ? 'border-danger/40 bg-danger-soft' : 'border-line bg-paper')}>
      <div className="flex items-start gap-3">
        {locked ? <Lock className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden /> : <Unlock className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />}
        <div>
          <p className={cx('font-bold', locked && 'text-danger')}>{locked ? t('Илгээлт хаагдсан', 'Submissions closed') : t('Илгээлт нээлттэй · 16:00 хүртэл (санал)', 'Submissions open · until 16:00 (proposed)')}</p>
          <p className="text-sm text-muted">{LIVE ? t('Хугацааг серверийн цагаар хэрэгжүүлнэ.', 'The deadline is enforced on the server clock.') : t('Хугацааны түгжээг уулзалтад харуулахын тулд гараар загварчилна.', 'The deadline lock is toggled by hand to show it in the meeting.')}</p>
        </div>
      </div>
      {!LIVE && (
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 self-start rounded-sm border border-line-strong bg-white px-3 sm:self-auto">
        <DemoTag>DEMO</DemoTag>
        <span className="text-sm font-semibold">{t('Хугацаа дууссан', 'Deadline passed')}</span>
        <input type="checkbox" role="switch" aria-checked={locked} checked={locked} onChange={(e) => act(A.setSubmissionsLocked(e.target.checked))} className="size-5 accent-charcoal" />
      </label>
      )}
    </div>
  );
}

function Field({ id, label, hint, error, children, optional }: { id: string; label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; optional?: boolean }) {
  const { t } = useLang();
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label} {optional ? <span className="font-normal text-muted">{t('(заавал биш)', '(optional)')}</span> : <span className="text-danger" aria-hidden>*</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="field-hint mt-0.5">
          {hint}
        </p>
      )}
      <div className="mt-2">{children}</div>
      <FieldError id={`${id}-err`} message={error} />
    </div>
  );
}

function SubmitForm() {
  const { state, extra } = useDemo();
  const { act, notify } = useToast();
  const { t, lang } = useLang();
  const me = currentApplicant(state)!;
  const team = teamOf(state, me)!;
  const existing = projectOfTeam(state, team.id);
  const tracks = LIVE ? (extra?.trackSeats ?? []).filter((track) => !track.archived || track.id === team.category || track.id === existing?.category) : CATEGORIES;
  const [d, setD] = useState<ProjectDraft>(() => (existing ? toDraft(existing, lang) : blank(team.category)));
  const [errors, setErrors] = useState<Record<string, L>>({});
  const [fileName, setFileName] = useState('');
  const locked = state.submissionsLocked;
  const [editing, setEditing] = useState(existing?.status !== 'submitted');

  const set = <K extends keyof ProjectDraft>(k: K, v: ProjectDraft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k])
      setErrors((e) => {
        const n = { ...e };
        delete n[k];
        return n;
      });
  };
  const a11y = (id: string, hint?: boolean) => ({
    id,
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': cx(hint && `${id}-hint`, errors[id] && `${id}-err`) || undefined,
  });

  if (existing?.status === 'submitted' && !editing) return <Submitted project={existing} onEdit={() => setEditing(true)} />;

  const submit = async () => {
    const e = validateProject(d);
    setErrors(e);
    if (Object.keys(e).filter((k) => e[k]).length) {
      notify(l('Шаардлагатай талбаруудыг бөглөнө үү.', 'Fill in the required fields.'), 'error');
      return;
    }
    const r = await act(A.submitProject(d));
    if (r.ok) setEditing(false);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-6 xl:col-span-8"
        aria-describedby={locked ? 'locked-note' : undefined}
      >
        {locked && (
          <p id="locked-note" role="status" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-sm font-semibold text-danger">
            {t('Хугацаа дууссан тул шинэ илгээлт, засвар хүлээн авахгүй (DEMO түгжээ).', 'The deadline has passed, so no new submissions or edits are accepted (DEMO lock).')}
          </p>
        )}
        <fieldset disabled={locked} className="space-y-6">
          <Panel
            id="basics"
            title={t('1. Төсөл', '1. Project')}
            eyebrow={t('Үндсэн мэдээлэл', 'Basics')}
            actions={
              LIVE ? undefined : (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="cobalt"
                  onClick={() => {
                    setD(exampleDraft(EXAMPLES.software, lang));
                    setErrors({});
                  }}
                >
                  {t('Жишээ: програм', 'Example: software')}
                </Button>
                <Button
                  size="sm"
                  variant="cobalt"
                  onClick={() => {
                    setD(exampleDraft(EXAMPLES.physical, lang));
                    setErrors({});
                  }}
                >
                  {t('Жишээ: биет', 'Example: physical')}
                </Button>
              </div>
              )
            }
          >
            <div className="space-y-5">
              <Field id="title" label={t('Төслийн нэр', 'Project name')} error={errors.title && t(errors.title)}>
                <input className="input" value={d.title} onChange={(e) => set('title', e.target.value)} maxLength={80} {...a11y('title')} />
              </Field>
              <fieldset>
                <legend className="field-label">{t('Чиглэл', 'Track')}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {tracks.map((c) => (
                    <label key={c.id} className="choice">
                      <input type="radio" name="category" checked={d.category === c.id} onChange={() => set('category', c.id as ProjectDraft['category'])} />
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span aria-hidden className={cx('size-2.5 rounded-[1px]', trackSwatch[c.id as keyof typeof trackSwatch] ?? 'bg-charcoal')} />
                        {c.name}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="field-label">{t('Төслийн төрөл', 'Project type')}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {KIND_OPTS.map((k) => (
                    <label key={k.id} className="choice">
                      <input type="radio" name="kind" checked={d.kind === k.id} onChange={() => set('kind', k.id)} />
                      <span>
                        <span className="flex items-center gap-2 font-semibold">
                          <k.icon className="size-4" aria-hidden /> {t(k.label)}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">{t(k.hint)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </Panel>

          <Panel id="story" title={t('2. Асуудал ба шийдэл', '2. Problem and solution')} eyebrow={t('Шүүгч эндээс эхэлж уншина', 'Judges start reading here')}>
            <div className="space-y-5">
              <Field id="problem" label={t('Ямар асуудлыг шийдэж байна вэ?', 'What problem are you solving?')} hint={t('Хэнд, ямар нөхцөлд хэрэгтэй вэ. 20+ тэмдэгт.', 'Who needs it and in what situation. 20+ characters.')} error={errors.problem && t(errors.problem)}>
                <textarea className="input" value={d.problem} onChange={(e) => set('problem', e.target.value)} {...a11y('problem', true)} />
              </Field>
              <Field id="solution" label={t('Таны шийдэл', 'Your solution')} hint={t('Юу хийсэн, хэрхэн ажилладаг. 20+ тэмдэгт.', 'What you built and how it works. 20+ characters.')} error={errors.solution && t(errors.solution)}>
                <textarea className="input" value={d.solution} onChange={(e) => set('solution', e.target.value)} {...a11y('solution', true)} />
              </Field>
              {LIVE && (
                <Field id="innovation" label={t('Юугаараа шинэлэг вэ?', 'What is new about it?')} optional hint={t('Одоо байгаа шийдлээс ялгаатай тал.', 'How it differs from what exists.')}>
                  <textarea className="input" maxLength={2000} value={d.innovation ?? ''} onChange={(e) => set('innovation', e.target.value)} />
                </Field>
              )}
            </div>
          </Panel>

          {/* Common region: everything the judge will verify sits together */}
          <Panel id="evidence" title={t('3. Нотолгоо', '3. Evidence')} eyebrow={t('Прототип ажилладгийг харуулах', 'Show that the prototype works')}>
            <div className="space-y-5">
              <Field id="evidence" label={t('Прототипын нотолгоо', 'Prototype evidence')} hint={t('Туршилт, хэмжилт, зураг, бичлэгийг тайлбарла. Шүүгч биечлэн шалгана.', 'Describe tests, measurements, photos or recordings. Judges check in person.')} error={errors.evidence && t(errors.evidence)}>
                <textarea className="input" value={d.evidence} onChange={(e) => set('evidence', e.target.value)} {...a11y('evidence', true)} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  id="repoUrl"
                  label={t('Кодын холбоос (жишээ)', 'Code link (example)')}
                  optional={d.kind !== 'software'}
                  hint={d.kind === 'software' ? t('Код эсвэл демо холбоосын аль нэг.', 'Either a code or a demo link.') : t('Биет төсөлд шаардлагагүй.', 'Not needed for physical projects.')}
                  error={errors.repoUrl && t(errors.repoUrl)}
                >
                  <input className="input" inputMode="url" placeholder="https://example.org/…" value={d.repoUrl} onChange={(e) => set('repoUrl', e.target.value)} {...a11y('repoUrl', true)} />
                </Field>
                <Field id="demoUrl" label={LIVE ? t('Бүтээгдэхүүний холбоос', 'Project showcase URL') : t('Демо холбоос (жишээ)', 'Demo link (example)')} optional hint={t('Холбоосыг нээж, ажиллуулахгүй.', 'Links are never opened or run.')} error={errors.demoUrl && t(errors.demoUrl)}>
                  <input className="input" inputMode="url" placeholder="https://example.org/…" value={d.demoUrl} onChange={(e) => set('demoUrl', e.target.value)} {...a11y('demoUrl', true)} />
                </Field>
                {LIVE && (
                  <Field id="videoUrl" label={t('Видео холбоос', 'Video link')} optional hint={t('YouTube, Drive г.м. — биет бүтээлийн нотолгоонд тохиромжтой.', 'YouTube, Drive, … — useful evidence for physical builds.')}>
                    <input className="input" inputMode="url" maxLength={300} placeholder="https://…" value={d.videoUrl ?? ''} onChange={(e) => set('videoUrl', e.target.value)} />
                  </Field>
                )}
              </div>
              {LIVE && d.kind !== 'physical' && (
                <label className="choice">
                  <input type="checkbox" checked={d.aiReviewConsent ?? false} onChange={(e) => set('aiReviewConsent', e.target.checked)} />
                  <span>
                    <span className="font-semibold">{t('Шүүгч Claude-аар техникийн дүгнэлт гаргуулахыг багаараа зөвшөөрнө', 'Our team allows judges to request a Claude technical review')}</span>
                    <span className="mt-0.5 block text-xs text-muted">{t('Зөвхөн GitHub репозиторийн README, код, тестийн хязгаартай хэсэг илгээгдэнэ; .env, түлхүүр, хувийн мэдээлэл хасагдана, код ажиллуулахгүй. Шийдвэрийг хүн гаргана. Хувийн репо бол зохион байгуулагчийн GitHub бүртгэлд зөвхөн унших эрх өгнө.', 'Only a bounded slice of your GitHub README, code and tests is sent; .env, keys and personal data are removed and nothing is executed. Humans decide. For a private repo, grant read-only access to the organizers’ GitHub account.')}</span>
                  </span>
                </label>
              )}
              {LIVE ? (
                <EvidenceUpload files={existing?.privateFiles ?? []} disabled={locked} />
              ) : (
              <div>
                <label htmlFor="mock-file" className="field-label">
                  {t('Файлын нэр', 'File name')} <span className="font-normal text-muted">{t('(жишээ — байршуулахгүй)', '(example — nothing is uploaded)')}</span>
                </label>
                <p id="mock-file-hint" className="field-hint mt-0.5">
                  {t('Бодит системд зураг/видео аюулгүй хадгалах шаардлагатай. Энд зөвхөн нэрийг тэмдэглэнэ.', 'A real system needs secure photo/video storage. Here only the name is recorded.')}
                </p>
                <div className="mt-2 flex gap-2">
                  <input id="mock-file" aria-describedby="mock-file-hint" className="input" value={fileName} placeholder="prototype-photo.jpg" onChange={(e) => setFileName(e.target.value)} maxLength={60} />
                  <Button
                    variant="outline"
                    onClick={() => {
                      const n = fileName.trim();
                      if (!n) return;
                      if (d.mockFiles.length >= 4) return notify(l('Хамгийн ихдээ 4 жишээ файл.', 'At most 4 example files.'), 'error');
                      set('mockFiles', [...d.mockFiles, t(`${n} (жишээ нэр)`, `${n} (example name)`)]);
                      setFileName('');
                    }}
                  >
                    <Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}
                  </Button>
                </div>
                {d.mockFiles.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {d.mockFiles.map((f) => (
                      <li key={f} className="inline-flex items-center gap-1 rounded-sm border border-line bg-white py-1 pr-1 pl-2 text-sm">
                        <FileText className="size-3.5 text-muted" aria-hidden /> {f}
                        <button type="button" className="grid size-8 place-items-center rounded-xs hover:bg-cream" aria-label={t(`${f} хасах`, `Remove ${f}`)} onClick={() => set('mockFiles', d.mockFiles.filter((x) => x !== f))}>
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              )}
            </div>
          </Panel>

          <Panel id="declarations" title={t('4. Мэдүүлэг', '4. Declarations')} eyebrow={t('AI ба өмнөх ажил', 'AI and prior work')}>
            <div className="space-y-5">
              <fieldset>
                <legend className="field-label">{t('AI хэрэгсэл ашигласан уу?', 'Did you use AI tools?')}</legend>
                <p className="field-hint mt-0.5">{t('AI ашиглахыг хориглохгүй — ил тод мэдүүлэх нь чухал.', 'AI is not banned — declaring it openly is what matters.')}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {AI_OPTS.map((o) => (
                    <label key={o.id} className="choice">
                      <input type="radio" name="aiUse" checked={d.aiUse === o.id} onChange={() => set('aiUse', o.id)} />
                      <span className="font-semibold">{t(o.label)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {d.aiUse !== 'none' && (
                <Field id="aiDetail" label={t('Юунд ашигласан бэ?', 'What was it used for?')} error={errors.aiDetail && t(errors.aiDetail)}>
                  <input className="input" value={d.aiDetail} onChange={(e) => set('aiDetail', e.target.value)} {...a11y('aiDetail')} />
                </Field>
              )}
              <label className="choice">
                <input type="checkbox" checked={d.priorWork} onChange={(e) => set('priorWork', e.target.checked)} />
                <span>
                  <span className="font-semibold">{t('Hackathon-оос өмнө хийсэн хэсэг бий', 'Part of it was built before the hackathon')}</span>
                  <span className="mt-0.5 block text-sm text-muted">{t('Урьдчилсан бэлтгэлийг ил тод мэдүүлнэ.', 'Declare earlier preparation openly.')}</span>
                </span>
              </label>
              {d.priorWork && (
                <Field id="priorWorkDetail" label={t('Өмнө хийсэн хэсэг', 'What was built before')} error={errors.priorWorkDetail && t(errors.priorWorkDetail)}>
                  <input className="input" value={d.priorWorkDetail} onChange={(e) => set('priorWorkDetail', e.target.value)} {...a11y('priorWorkDetail')} />
                </Field>
              )}
            </div>
          </Panel>
        </fieldset>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={locked} onClick={() => act(A.saveDraft(d))}>
            <Save className="size-4" aria-hidden /> {t('Ноорог хадгалах', 'Save draft')}
          </Button>
          {LIVE && <label className="choice mb-3">
            <input type="checkbox" checked={d.expoConsent ?? false} onChange={(event) => set('expoConsent', event.target.checked)} />
            <span>{t('Зохион байгуулагч баталбал төслийн нэр, багийн нэр, асуудал ба шийдлийг Expo-д нийтлэхийг зөвшөөрнө. Хувийн файл, нотолгоо нийтлэгдэхгүй.', 'If organizers approve, the project title, team name, problem and solution may appear in the Expo. Private files and evidence are never published.')}</span>
          </label>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={locked}>
            <Send className="size-4" aria-hidden /> {LIVE ? t('Төсөл илгээх', 'Submit project') : t('DEMO илгээх', 'Submit DEMO')}
          </button>
        </div>
      </form>

      <aside className="xl:col-span-4">
        <div className="space-y-6 xl:sticky xl:top-[136px]">
          <Panel title={t('Шалгах хуудас', 'Checklist')} eyebrow={t(team.name)} id="checklist">
            <ul className="space-y-2 text-sm">
              {[
                [t('Төслийн нэр', 'Project name'), d.title.trim().length >= 4],
                [t('Асуудал', 'Problem'), d.problem.trim().length >= 20],
                [t('Шийдэл', 'Solution'), d.solution.trim().length >= 20],
                [t('Нотолгоо', 'Evidence'), d.evidence.trim().length >= 20],
                [d.kind === 'software' ? t('Код/демо холбоос', 'Code/demo link') : t('Код шаардлагагүй', 'No code needed'), d.kind !== 'software' || !!(d.repoUrl || d.demoUrl)],
                [t('AI мэдүүлэг', 'AI declaration'), d.aiUse === 'none' || d.aiDetail.trim().length >= 10],
              ].map(([label, ok]) => (
                <li key={String(label)} className="flex items-center gap-2">
                  {ok ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <span aria-hidden className="size-4 rounded-full border-2 border-line-strong" />}
                  <span className={ok ? 'font-semibold' : 'text-muted'}>
                    {label}
                    <span className="sr-only">{ok ? t(' — бэлэн', ' — ready') : t(' — дутуу', ' — missing')}</span>
                  </span>
                </li>
              ))}
            </ul>
            {existing && <p className="mt-4 border-t border-line pt-3 text-xs text-muted">{t('Сүүлд хадгалсан', 'Last saved')}: {existing.updatedAt} · {existing.status === 'submitted' ? t('илгээсэн', 'submitted') : t('ноорог', 'draft')}</p>}
          </Panel>
          <Panel title={t('Хэрхэн шүүх вэ', 'How judging works')} eyebrow={t('100 оноо · хүн шүүгч', '100 points · human judges')} id="how">
            <p className="text-sm leading-6 text-muted">
              {t(
                'Илгээмэгц хоёр бие даасан шүүгчийн дараалалд орно. AI-ийн техникийн шинжилгээ нь зөвхөн нотолгоог цэгцэлнэ — оноонд нөлөөлөхгүй.',
                'Once submitted it goes into two independent judges’ queues. The AI technical analysis only organises the evidence — it does not affect scores.',
              )}
            </p>
          </Panel>
        </div>
      </aside>
    </div>
  );
}

function Submitted({ project, onEdit }: { project: Project; onEdit: () => void }) {
  const { state } = useDemo();
  const { t } = useLang();
  const judges = state.assignments.filter((a) => a.projectId === project.id && a.status === 'open').map((a) => t(byId(state.judges, a.judgeId)?.name ?? ''));
  return (
    <div className="anim-rise grid gap-6 xl:grid-cols-12">
      <div className="xl:col-span-8">
        <div role="status" className="rounded-lg border-2 border-charcoal bg-paper p-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusTag tone="success">{t('Илгээсэн', 'Submitted')} {project.submittedAt}</StatusTag>
            <TrackTag id={project.category} long />
            <DemoTag />
          </div>
          <h2 className="font-display mt-4 text-4xl leading-none font-extrabold uppercase">{t(project.title)}</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="eyebrow text-muted">{t('Асуудал', 'Problem')}</dt>
              <dd className="mt-1 text-[0.9375rem] leading-6">{t(project.problem)}</dd>
            </div>
            <div>
              <dt className="eyebrow text-muted">{t('Шийдэл', 'Solution')}</dt>
              <dd className="mt-1 text-[0.9375rem] leading-6">{t(project.solution)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="eyebrow text-muted">{t('Нотолгоо', 'Evidence')}</dt>
              <dd className="mt-1 text-[0.9375rem] leading-6">{t(project.evidence)}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
            <Button variant="outline" onClick={onEdit} disabled={state.submissionsLocked}>
              {t('Илгээлтийг засах', 'Edit submission')}
            </Button>
            <ButtonLink href="/projects" variant="ghost">
              {t('Галерейд харах', 'View in gallery')}
            </ButtonLink>
          </div>
        </div>
      </div>
      <Panel className="self-start xl:col-span-4" title={t('Шүүлтэд холбогдсон', 'Linked to judging')} eyebrow={t('Холбоотой урсгал', 'Connected flow')} id="linked">
        <p className="flex items-start gap-2 text-sm leading-6">
          <Gavel className="mt-0.5 size-4 shrink-0 text-cobalt" aria-hidden />
          <span>
            {t('Дараалалд нэмэгдсэн', 'Added to the queues of')}: <strong>{judges.join(', ') || '—'}</strong>. {t('Хоёр бие даасан хүний үнэлгээ.', 'Two independent human reviews.')}
          </span>
        </p>
        <ButtonLink href="/judge" variant="primary" size="sm" className="mt-4 w-full">
          {t('Шүүгчийн самбар', 'Judge panel')}
        </ButtonLink>
      </Panel>
    </div>
  );
}
