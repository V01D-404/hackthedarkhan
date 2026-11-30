'use client';

// Live-mode control panels for organizers and administrators. Every button calls a server action;
// the server decides whether the caller is allowed (this UI only hides what would be refused anyway).
import { Check, Megaphone, ShieldCheck, Trash2, UserCog } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Button, cx, EmptyState, Panel, StatusTag, TrackTag } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { lifecycleLabel } from '@/features/auth/auth-forms';
import { A } from '@/lib/demo/actions';
import { affiliationLabel } from '@/lib/demo/config';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';

const STEPS = ['CONCEPT', 'INTERNAL_TESTING', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'EVENT_LIVE', 'EVENT_COMPLETED'] as const;
const NEXT: Record<string, string[]> = {
  CONCEPT: ['INTERNAL_TESTING'],
  INTERNAL_TESTING: ['CONCEPT', 'REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'EVENT_LIVE'],
  EVENT_LIVE: ['EVENT_COMPLETED'],
  EVENT_COMPLETED: [],
};

export function OrganizerLive() {
  const { user } = useDemo();
  const isAdmin = !!user?.roles.includes('admin');
  return (
    <div className="mt-6 space-y-6">
      <LifecyclePanel isAdmin={isAdmin} />
      <ReviewQueue />
      <div className="grid gap-6 xl:grid-cols-2">
        <SettingsPanel />
        <AnnouncementsPanel />
      </div>
      <ExpoAndGuidePanel />
      <RolesPanel isAdmin={isAdmin} />
    </div>
  );
}

function LifecyclePanel({ isAdmin }: { isAdmin: boolean }) {
  const { extra } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const [target, setTarget] = useState<string | null>(null);
  const [purge, setPurge] = useState(false);
  const current = extra?.lifecycle ?? 'INTERNAL_TESTING';
  const idx = STEPS.indexOf(current);
  return (
    <Panel id="lifecycle" tone="dark" title={t('Эвентийн үе шат', 'Event lifecycle')} eyebrow={t('Нээлтийн хяналт · зөвхөн администратор', 'Launch control · administrators only')}>
      {/* Continuity: one rail, the current stage is the only orange node */}
      <ol className="grid gap-2 sm:grid-cols-6">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === idx ? 'step' : undefined} className={cx('rounded-sm border px-3 py-2.5 text-xs font-semibold transition-colors duration-300', i === idx ? 'border-orange bg-orange text-charcoal' : i < idx ? 'border-charcoal-3 bg-charcoal-3 text-on-dark' : 'border-charcoal-3 text-on-dark-muted')}>
            <span className="block font-mono text-[10px] opacity-70">{String(i + 1).padStart(2, '0')}</span>
            {t(lifecycleLabel(s))}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {isAdmin ? (
          NEXT[current].map((to) => (
            <Button key={to} size="sm" variant={STEPS.indexOf(to as (typeof STEPS)[number]) > idx ? 'primary' : 'outline'} onClick={() => setTarget(to)}>
              → {t(lifecycleLabel(to))}
            </Button>
          ))
        ) : (
          <p className="text-sm text-on-dark-muted">{t('Үе шатыг зөвхөн администратор солино.', 'Only an administrator can change the stage.')}</p>
        )}
        {isAdmin && (extra?.fixtureCount ?? 0) > 0 && (
          <Button size="sm" variant="danger" onClick={() => setPurge(true)}>
            <Trash2 className="size-4" aria-hidden /> {t(`${extra?.fixtureCount} зохиомол бүртгэл устгах`, `Remove ${extra?.fixtureCount} fictional accounts`)}
          </Button>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-on-dark-muted">
        {t('Бодит бүртгэл зөвхөн “Бүртгэл нээлттэй” шатанд нээгдэнэ. Зохиомол туршилтын бүртгэл байгаа үед нээх боломжгүй.', 'Real registration only opens in “Registration open”. It cannot be opened while fictional test accounts exist.')}
      </p>
      <ConfirmDialog open={!!target} tone="dark" title={t('Үе шат солих уу?', 'Change the stage?')} confirmLabel={t('Солих', 'Change')} onClose={() => setTarget(null)} onConfirm={() => target && void act(A.setLifecycle(target))}>
        <p>
          {t(lifecycleLabel(current))} → <strong>{t(lifecycleLabel(target ?? undefined))}</strong>
        </p>
        <p className="text-sm text-muted">{t('Энэ үйлдэл аудитын бүртгэлд үлдэнэ.', 'This is recorded in the audit log.')}</p>
      </ConfirmDialog>
      <ConfirmDialog open={purge} title={t('Зохиомол бүртгэлүүдийг устгах уу?', 'Remove fictional accounts?')} confirmLabel={t('Устгах', 'Remove')} onClose={() => setPurge(false)} onConfirm={() => void act(A.purgeFixtures())}>
        <p>{t('Туршилтын бүх зохиомол хэрэглэгч, тэдний баг, төсөл, оноо устна. Бодит бүртгэлд нөлөөлөхгүй.', 'All fictional test users and their teams, projects and scores are deleted. Real accounts are not affected.')}</p>
      </ConfirmDialog>
    </Panel>
  );
}

function ReviewQueue() {
  const { state, extra } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const queue = state.applicants.filter((a) => a.status === 'review' && !!extra?.consent?.[a.id]);
  return (
    <Panel id="review" title={t('Асран хамгаалагчийн зөвшөөрөл', 'Application review')} eyebrow={t(`${queue.length} хүлээгдэж буй`, `${queue.length} waiting`)} bodyClassName="p-0">
      {queue.length === 0 ? (
        <div className="p-4">
          <EmptyState icon={<Check />} title={t('Баталгаажуулах зөвшөөрөл алга', 'Nothing to review')} />
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {queue.map((a, i) => {
            const c = extra?.consent?.[a.id];
            const minor = a.ageBand !== 'Open';
            const blocked = minor && !c?.verified;
            return (
              <li key={a.id} className="anim-row flex flex-col gap-3 p-4 lg:flex-row lg:items-center" style={{ '--i': i } as React.CSSProperties}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {a.displayName}
                    <TrackTag id={a.category} />
                    <StatusTag tone="neutral">{a.ageBand}</StatusTag>
                    <StatusTag tone={a.status === 'waitlist' ? 'warning' : 'info'}>{a.status === 'waitlist' ? t('Хүлээлгэд', 'Waitlisted') : t('Зөвшөөрөл', 'In review')}</StatusTag>
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {t(affiliationLabel(a.affiliation))} · {a.skills.join(', ')}
                  </p>
                  {minor && (
                    <p className={cx('mt-1.5 flex items-center gap-1.5 text-xs font-semibold', c?.verified ? 'text-success' : 'text-warning')}>
                      <ShieldCheck className="size-3.5" aria-hidden />
                      {c?.verified ? t('Асран хамгаалагчийн зөвшөөрөл баталгаажсан', 'Guardian consent verified') : t('Асран хамгаалагчийн зөвшөөрлийг баталгаажуулах шаардлагатай', 'Guardian consent must be verified first')}
                    </p>
                  )}
                  {minor && c && !c.verified && (
                    <p className="mt-1 text-xs text-muted">
                      {t('Асран хамгаалагч', 'Guardian')}: <span className="font-semibold text-charcoal">{c.guardianName}</span> · <span className="font-mono">{c.guardianContact}</span>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {blocked && (
                    <Button size="sm" variant="cobalt" onClick={() => void act(A.verifyGuardian(a.id))}>
                      <ShieldCheck className="size-4" aria-hidden /> {t('Зөвшөөрөл баталгаажсан', 'Consent verified')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function SettingsPanel() {
  const { extra } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  return (
    <Panel id="settings" title={t('Эвентийн тохиргоо', 'Event settings')} eyebrow={t('Түр тоо · батлагдаагүй', 'Provisional · not confirmed')}>
      <form
        key={`${extra?.capacity}-${extra?.merchTotal}-${extra?.submissionDeadline}`}
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const deadline = String(f.get('deadline') ?? '');
          void act(A.updateSettings({ capacity: Number(f.get('capacity')), trackCapacity: { digital: Number(f.get('digital')), engineering: Number(f.get('engineering')), open: Number(f.get('open')) }, merchTotal: Number(f.get('merch')), submissionDeadline: deadline ? new Date(deadline).toISOString() : null }));
        }}
      >
        <div>
          <label htmlFor="set-capacity" className="field-label text-sm">
            {t('Багтаамж', 'Capacity')}
          </label>
          <input id="set-capacity" name="capacity" type="number" min={1} max={500} defaultValue={extra?.capacity ?? 80} className="input mt-1" />
        </div>
        <div>
          <label htmlFor="set-merch" className="field-label text-sm">
            {t('Merch иж бүрдэл', 'Merch kits')}
          </label>
          <input id="set-merch" name="merch" type="number" min={0} max={2000} defaultValue={extra?.merchTotal ?? 0} className="input mt-1" />
        </div>
        {([{ id: 'digital', label: 'Дижитал ба хиймэл оюун' }, { id: 'engineering', label: 'Шинэ бүтээл ба инженерчлэл' }, { id: 'open', label: 'Нээлттэй инновац' }] as const).map(({ id, label }) => {
          const track = extra?.trackSeats.find((row) => row.id === id);
          return <label key={id} className="field-label text-sm">{label} · {track?.used ?? 0} бүртгэгдсэн
            <input name={id} type="number" min={track?.used ?? 0} max={500} defaultValue={track?.capacity ?? 0} required className="input mt-1" />
          </label>;
        })}
        <div className="sm:col-span-2">
          <label htmlFor="set-deadline" className="field-label text-sm">
            {t('Илгээлтийн эцсийн хугацаа', 'Submission deadline')}
          </label>
          <input id="set-deadline" name="deadline" type="datetime-local" defaultValue={extra?.submissionDeadline ? toLocalInput(extra.submissionDeadline) : ''} className="input mt-1" />
          <p className="field-hint mt-1">{t('Серверийн цагаар хэрэгжинэ. Хоосон бол гараар хаана.', 'Enforced on the server clock. Leave empty to close manually.')}</p>
        </div>
        <Button type="submit" variant="dark" className="sm:col-span-2">
          {t('Хадгалах', 'Save')}
        </Button>
      </form>
    </Panel>
  );
}

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function AnnouncementsPanel() {
  const { extra } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  return (
    <Panel id="announcements" title={t('Мэдэгдэл', 'Announcements')} eyebrow={t('Апп дотор', 'In-app')}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const r = await act(A.createAnnouncement(String(f.get('title')), String(f.get('body')), f.get('audience') as 'all'));
          if (r.ok) form.reset();
        }}
      >
        <label htmlFor="an-title" className="sr-only">
          {t('Гарчиг', 'Title')}
        </label>
        <input id="an-title" name="title" required minLength={3} maxLength={120} placeholder={t('Гарчиг', 'Title')} className="input" />
        <label htmlFor="an-body" className="sr-only">
          {t('Агуулга', 'Message')}
        </label>
        <textarea id="an-body" name="body" required minLength={3} maxLength={1000} placeholder={t('Агуулга', 'Message')} className="input min-h-20" />
        <div className="flex gap-2">
          <label htmlFor="an-audience" className="sr-only">
            {t('Хэнд', 'Audience')}
          </label>
          <select id="an-audience" name="audience" className="input w-auto flex-1" defaultValue="all">
            <option value="all">{t('Бүгд', 'Everyone')}</option>
            <option value="builders">Builders</option>
            <option value="crew">Crew</option>
            <option value="judges">{t('Шүүгчид', 'Judges')}</option>
          </select>
          <Button type="submit" variant="primary">
            <Megaphone className="size-4" aria-hidden /> {t('Нийтлэх', 'Publish')}
          </Button>
        </div>
      </form>
      {(extra?.announcements.length ?? 0) > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {extra!.announcements.slice(0, 5).map((a) => (
            <li key={a.id} className="anim-rise py-2.5 text-sm">
              <p className="font-semibold">
                <span className="font-mono text-xs text-muted">{a.at}</span> · {a.title}
              </p>
              <p className="text-muted">{a.body}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const ROLE_OPTIONS = ['crew', 'judge', 'organizer', 'admin'] as const;

function RolesPanel({ isAdmin }: { isAdmin: boolean }) {
  const { extra, user } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const [q, setQ] = useState('');
  const users = (extra?.users ?? []).filter((u) => !q || u.displayName.toLowerCase().includes(q.toLowerCase()) || u.email.includes(q.toLowerCase()));
  return (
    <Panel id="roles" title={t('Хэрэглэгч ба эрх', 'Users and roles')} eyebrow={t('Эрхийг сервер шалгана', 'Roles are enforced on the server')} bodyClassName="p-0">
      <div className="border-b border-line p-4">
        <label htmlFor="role-q" className="sr-only">
          {t('Хэрэглэгч хайх', 'Search users')}
        </label>
        <input id="role-q" className="input" placeholder={t('Нэр эсвэл имэйл', 'Name or email')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="scroll-region max-h-[420px] overflow-auto" role="region" aria-label={t('Хэрэглэгчдийн хүснэгт', 'Users table')} tabIndex={0}>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 bg-cream text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-semibold">
                {t('Хэрэглэгч', 'User')}
              </th>
              <th scope="col" className="px-4 py-2 font-semibold">
                <UserCog className="mr-1 inline size-3.5" aria-hidden />
                {t('Эрх', 'Roles')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2.5">
                  <p className="font-semibold">
                    {u.displayName} {u.id === user?.id && <span className="font-normal text-muted">{t('(та)', '(you)')}</span>}
                  </p>
                  <p className="font-mono text-xs text-muted">{u.email}</p>
                  {u.isFixture && <StatusTag tone="demo">{t('Зохиомол', 'Fixture')}</StatusTag>}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.map((r) => {
                      const has = u.roles.includes(r);
                      const can = isAdmin || r === 'crew' || r === 'judge';
                      return (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={has}
                          aria-disabled={!can ? 'true' : undefined}
                          onClick={() => can && void act(A.setRole(u.id, r, !has))}
                          className={cx('btn btn-sm min-h-9 px-2.5 text-xs', has ? 'btn-dark' : 'btn-outline', !can && 'opacity-40')}
                        >
                          {r}
                        </button>
                      );
                    })}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function ExpoAndGuidePanel() {
  const { state, extra } = useDemo();
  const { act } = useToast();
  const projects = state.projects.filter((project) => project.status === 'submitted' && project.expoConsent);
  const { t } = useLang();
  return (
    <Panel id="expo-and-guide" title="Үзэсгэлэн ба Тарвага туслах">
      <label className="choice">
        <input type="checkbox" checked={extra?.guideEnabled ?? false} onChange={(event) => void act(A.setGuide(event.target.checked))} />
        <span>Тарвага туслахын хиймэл оюуны нэмэлт хариултыг идэвхжүүлэх</span>
      </label>
      <p className="mt-4 font-bold">Нийтлэхийг зөвшөөрсөн төслүүд</p>
      {projects.length ? <ul className="divide-y divide-line">{projects.map((project) => (
        <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <details className="min-w-0">
            <summary className="cursor-pointer font-bold">{t(project.title)}</summary>
            <p className="mt-2">{t(project.problem)}</p>
            <p className="mt-1">{t(project.solution)}</p>
          </details>
          <Button variant="outline" onClick={() => void act(A.approveExpoProject(project.id, !project.expoApproved))}>
            {project.expoApproved ? 'Нуух' : 'Үзэсгэлэнд нийтлэх'}
          </Button>
        </li>
      ))}</ul> : <p className="mt-2 text-muted">Зөвшөөрөлтэй илгээлт хараахан алга.</p>}
    </Panel>
  );
}
