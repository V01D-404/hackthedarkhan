'use client';

import { LIVE } from '@/lib/app-mode';
import { LiveNoTeam } from './live-team';
import { SkillsEditor, TeamRecruiting } from './team-recruiting';
import { ArrowRight, Check, LogOut, RotateCcw, ShieldAlert, Sparkles, UserPlus, Users, X } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Button, ButtonLink, cx, DemoTag, EmptyState, Panel, SkillTag, StatusTag, TrackTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { EVENT, PRESET_TEAM_NAMES, SKILLS, skillLabel } from '@/lib/demo/config';
import { byId, currentApplicant, joinableTeams, membersOf, openBuilders, pendingInvites, seatsUsed, suggestions, teamOf } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';

import type { Applicant, Skill } from '@/lib/demo/types';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

export function TeamBuilder() {
  const { state } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  return (
    <>
      <PageHeader
        eyebrow={t('Builder · Баг', 'Builder · Team')}
        status={<DemoTag />}
        title={t('Баг бүрдүүлэх', 'Team building')}
        lede={t(
          `Хамгийн ихдээ ${EVENT.maxTeamSize} хүн. Санал болголт зөвхөн сайн дураар opt-in хийсэн, ижил насны бүлгийн builder-ээс. Автомат хуваарилалт, бодит чат байхгүй.`,
          `Up to ${EVENT.maxTeamSize} people. Suggestions come only from builders in the same age band who opted in. No automatic assignment and no real chat.`,
        )}
      />
      <StoreGate>
        {me && LIVE && me.status !== 'accepted' ? (
          <EmptyState icon={<Users />} title={t('Зөвхөн хүлээн авагдсан оролцогч баг бүрдүүлнэ', 'Only accepted participants can build a team')}>
            {t('Таны өргөдөл шийдэгдсэний дараа энэ хэсэг нээгдэнэ.', 'This opens once your application is decided.')}
          </EmptyState>
        ) : me ? (
          <Workspace me={me} />
        ) : (
          <EmptyState icon={<Users />} title={LIVE ? t('Эхлээд хакатонд бүртгүүлнэ үү', 'Apply to the hackathon first') : t('Эхлээд бүртгэлийн загвар бөглөнө үү', 'Fill in the application mock-up first')} action={<ButtonLink href="/apply" variant="primary">{LIVE ? t('Хакатоны бүртгэл', 'Event registration') : t('Бүртгэлийн загвар', 'Application mock-up')}</ButtonLink>}>
            {t('Баг бүрдүүлэх нь DEMO өргөдөл илгээсний дараа нээгдэнэ.', 'Team building opens after a DEMO application is sent.')}
          </EmptyState>
        )}
      </StoreGate>
    </>
  );
}

function Workspace({ me }: { me: Applicant }) {
  const { state } = useDemo();
  const { act, notify } = useToast();
  const { t } = useLang();
  const team = teamOf(state, me);
  const full = team ? seatsUsed(state, team) >= EVENT.maxTeamSize : false;
  const recs = suggestions(state, me).slice(0, 3);
  const [bandFilter, setBandFilter] = useState<'mine' | 'all'>('mine');
  const [skillFilter, setSkillFilter] = useState<Skill | 'all'>('all');
  const browse = openBuilders(state, me).filter((a) => (bandFilter === 'all' || a.ageBand === me.ageBand) && (skillFilter === 'all' || a.skills.includes(skillFilter)));
  const invitedIds = new Set(pendingInvites(state, team?.id).map((i) => i.applicantId));

  /** aria-disabled pattern: the control stays focusable and explains WHY the action is rejected. */
  const tryInvite = (a: Applicant) => act(A.inviteBuilder(a.id));
  const blockReason = (a: Applicant): L | null => {
    if (!team) return l('Эхлээд баг үүсгэнэ үү', 'Create a team first');
    if (a.ageBand !== team.ageBand) return l(`Насны бүлэг өөр (${a.ageBand})`, `Different age band (${a.ageBand})`);
    if (invitedIds.has(a.id)) return l('Урилга илгээсэн', 'Already invited');
    if (full) return l(`Баг дүүрсэн (${EVENT.maxTeamSize}/${EVENT.maxTeamSize})`, `Team full (${EVENT.maxTeamSize}/${EVENT.maxTeamSize})`);
    return null;
  };

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <div className="order-2 space-y-6 xl:order-1 xl:col-span-8">
        {LIVE && <TeamRecruiting />}
        {/* Suggestions — explainable, deterministic */}
        <Panel
          id="suggestions"
          title={t('Ур чадвараа нөхөх санал', 'Skill-matching suggestions')}
          eyebrow={t(`Тайлбартай тааруулалт · ${me.ageBand} бүлэг`, `Explained matching · ${me.ageBand} band`)}
          actions={
            state.dismissedSuggestions.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => act(A.restoreSuggestions())}>
                <RotateCcw className="size-4" aria-hidden /> {t('Алгассаныг сэргээх', 'Restore skipped')} ({state.dismissedSuggestions.length})
              </Button>
            )
          }
        >
          <p className="mb-4 flex items-start gap-2 text-sm leading-6 text-muted">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-cobalt" aria-hidden />
            {t(
              'Оноо = багт дутуу ур чадвар бүрд 2 + ижил чиглэл 1. AI биш — ил тод дүрэм. Холимог насны санал хэзээ ч автоматаар гарахгүй.',
              'Score = 2 for each skill your team is missing + 1 for the same track. Not AI — a transparent rule. Mixed-age suggestions never appear automatically.',
            )}
          </p>
          {recs.length === 0 ? (
            <EmptyState icon={<Users />} title={t('Одоогоор тохирох санал алга', 'No matching suggestions right now')}>
              {full ? t('Баг дүүрсэн байна.', 'The team is full.') : t('Ижил насны бүлгийн opt-in builder бүгд багтай эсвэл алгасагдсан.', 'Every opted-in builder in your age band already has a team or was skipped.')}
            </EmptyState>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-3">
              {recs.map((r) => {
                const reason = blockReason(r.applicant);
                return (
                  <li key={r.applicant.id} className="anim-rise flex flex-col rounded-md border border-charcoal bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold">{r.applicant.displayName}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <TrackTag id={r.applicant.category} />
                          <StatusTag tone="neutral">{r.applicant.ageBand}</StatusTag>
                        </div>
                      </div>
                      <span className="font-display text-3xl leading-none font-extrabold text-cobalt tabular-nums" aria-label={t(`Тохирлын оноо ${r.score}`, `Match score ${r.score}`)}>
                        +{r.score}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {r.applicant.skills.map((s) => (
                        <SkillTag key={s} skill={s} highlight={r.newSkills.includes(s)} />
                      ))}
                    </div>
                    <p className="mt-3 text-sm leading-5 text-muted">
                      {r.newSkills.length > 0 ? (
                        <>
                          {t('Танай багт дутуу', 'Your team lacks')}: <strong className="text-charcoal">{r.newSkills.map((s) => t(skillLabel(s))).join(', ')}</strong>
                        </>
                      ) : (
                        t('Шинэ ур чадвар нэмэхгүй', 'Adds no new skills')
                      )}
                      {r.sameCategory && t(' · ижил чиглэл', ' · same track')}
                    </p>
                    <div className="mt-auto flex gap-2 pt-4">
                      <button
                        type="button"
                        className="btn btn-sm btn-dark flex-1"
                        aria-disabled={reason ? 'true' : undefined}
                        onClick={() => (reason ? notify(l(`Урих боломжгүй: ${reason.mn}.`, `Cannot invite: ${reason.en}.`), 'error') : tryInvite(r.applicant))}
                      >
                        <UserPlus className="size-4" aria-hidden /> {t('Урих', 'Invite')}
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => act(A.dismissSuggestion(r.applicant.id))} aria-label={t(`${r.applicant.displayName}-ийн саналыг алгасах`, `Skip suggestion ${r.applicant.displayName}`)}>
                        <X className="size-4" aria-hidden /> {t('Алгасах', 'Skip')}
                      </button>
                    </div>
                    {reason && <p className="mt-2 text-xs font-semibold text-muted">{t(reason)}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Browse */}
        <Panel id="browse" title={t('Opt-in builder-үүд', 'Opted-in builders')} eyebrow={t('Хайх ба шүүх', 'Search and filter')}>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="band-filter" className="field-label text-sm">
                {t('Насны бүлэг', 'Age band')}
              </label>
              <select id="band-filter" className="input mt-1" value={bandFilter} onChange={(e) => setBandFilter(e.target.value as 'mine' | 'all')}>
                <option value="mine">{t(`Зөвхөн миний бүлэг (${me.ageBand})`, `My band only (${me.ageBand})`)}</option>
                <option value="all">{t('Бүх бүлэг (урих боломжгүйг ч харуулах)', 'All bands (also shows who cannot be invited)')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="skill-filter" className="field-label text-sm">
                {t('Ур чадвар', 'Skill')}
              </label>
              <select id="skill-filter" className="input mt-1" value={skillFilter} onChange={(e) => setSkillFilter(e.target.value as Skill | 'all')}>
                <option value="all">{t('Бүх ур чадвар', 'All skills')}</option>
                {SKILLS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(s.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {browse.length} builder
          </p>
          {browse.length === 0 ? (
            <EmptyState icon={<Users />} title={t('Шүүлтүүрт тохирох builder алга', 'No builders match the filters')}
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBandFilter('mine');
                    setSkillFilter('all');
                  }}
                >
                  {t('Шүүлтүүр арилгах', 'Clear filters')}
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-line rounded-md border border-line bg-white">
              {browse.map((a) => {
                const reason = blockReason(a);
                const crossBand = a.ageBand !== me.ageBand;
                return (
                  <li key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {a.displayName}
                        <TrackTag id={a.category} />
                        <StatusTag tone={crossBand ? 'danger' : 'neutral'}>{a.ageBand}</StatusTag>
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {a.skills.map((s) => (
                          <SkillTag key={s} skill={s} />
                        ))}
                      </div>
                      {crossBand && (
                        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-danger">
                          <ShieldAlert className="size-3.5" aria-hidden /> {t('Насны хамгаалалт: өөр бүлгийнхнийг холих нь зөвхөн батлагдсан хяналтын дүрмээр.', 'Age safeguard: mixing bands only under approved supervision rules.')}
                        </p>
                      )}
                    </div>
                    <button type="button" className="btn btn-sm btn-outline" aria-disabled={reason ? 'true' : undefined} onClick={() => tryInvite(a)}>
                      <UserPlus className="size-4" aria-hidden /> {invitedIds.has(a.id) ? t('Урьсан', 'Invited') : t('Урих', 'Invite')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="order-1 xl:order-2 xl:col-span-4">
        <div className="space-y-6 xl:sticky xl:top-[136px]">
          {LIVE && <SkillsEditor key={me.skills.join('|')} skills={me.skills} />}
          {team ? <Roster /> : LIVE ? <LiveNoTeam me={me} /> : <NoTeam me={me} />}
        </div>
      </div>
    </div>
  );
}

function NoTeam({ me }: { me: Applicant }) {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const [name, setName] = useState<L>(PRESET_TEAM_NAMES[0]);
  const teams = joinableTeams(state, me);
  return (
    <>
      <Panel id="create" title={t('Баг үүсгэх', 'Create a team')} eyebrow={t('Алхам 1', 'Step 1')}>
        <fieldset>
          <legend className="field-label text-sm">{t('Багийн нэр (бэлэн жишээ)', 'Team name (preset example)')}</legend>
          <div className="mt-2 grid gap-2">
            {PRESET_TEAM_NAMES.map((n) => (
              <label key={n.en} className="choice py-2.5">
                <input type="radio" name="team-name" checked={name.en === n.en} onChange={() => setName(n)} />
                <span className="font-semibold">{t(n)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button variant="primary" className="mt-4 w-full" onClick={() => act(A.createTeam(name))}>
          <Users className="size-4" aria-hidden /> {t('Баг үүсгэх', 'Create team')}
        </Button>
      </Panel>
      <Panel id="join" title={t('Нээлттэй багт нэгдэх', 'Join an open team')} eyebrow={t(`${me.ageBand} бүлэг · сул суудалтай`, `${me.ageBand} band · seats available`)}>
        {teams.length === 0 ? (
          <p className="text-sm text-muted">{t('Таны насны бүлэгт сул суудалтай баг одоогоор алга.', 'No team in your age band has a free seat right now.')}</p>
        ) : (
          <ul className="space-y-2">
            {teams.map((tm) => (
              <li key={tm.id} className="flex items-center gap-3 rounded-sm border border-line bg-white p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t(tm.name)}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    <TrackTag id={tm.category} /> {seatsUsed(state, tm)}/{EVENT.maxTeamSize}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => act(A.joinTeam(tm.id))}>
                  {t('Нэгдэх', 'Join')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function Roster() {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const me = currentApplicant(state)!;
  const team = teamOf(state, me)!;
  const members = membersOf(state, team);
  const pending = pendingInvites(state, team.id);
  const used = members.length + pending.length;
  const [leaving, setLeaving] = useState(false);
  const recent = state.invites.filter((i) => i.teamId === team.id && i.status === 'declined').slice(-2);

  return (
    <Panel
      id="roster"
      title={t(team.name)}
      eyebrow={t('Таны баг', 'Your team')}
      actions={
        <StatusTag tone={used >= EVENT.maxTeamSize ? 'success' : 'info'}>
          {used}/{EVENT.maxTeamSize} {t('суудал', 'seats')}
        </StatusTag>
      }
    >
      <div className="flex flex-wrap gap-2">
        <TrackTag id={team.category} long />
        <StatusTag tone="neutral">{t(`${team.ageBand} бүлэг`, `${team.ageBand} band`)}</StatusTag>
      </div>
      <ol className="mt-4 space-y-2" aria-label={t('Багийн суудлууд', 'Team seats')}>
        {members.map((m) => (
          <li key={m.id} className="anim-rise flex items-center gap-3 rounded-sm border border-charcoal bg-white p-3">
            <span aria-hidden className={cx('size-2.5 rounded-[1px]', m.id === me.id ? 'bg-orange' : 'bg-charcoal')} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {m.displayName} {m.id === me.id && <span className="font-normal text-muted">{t('(та)', '(you)')}</span>}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {m.skills.map((s) => (
                  <SkillTag key={s} skill={s} />
                ))}
              </div>
            </div>
            <Check className="size-4 text-success" aria-label={t('Гишүүн', 'Member')} />
          </li>
        ))}
        {pending.map((inv) => {
          const a = byId(state.applicants, inv.applicantId)!;
          return (
            <li key={inv.id} className="anim-rise rounded-sm border border-dashed border-cobalt bg-cobalt-soft/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{a.displayName}</p>
                <StatusTag tone="info">{t('Урилга хүлээгдэж буй', 'Invite pending')}</StatusTag>
              </div>
              {LIVE ? (
                <p className="mt-2 text-xs text-muted">{t('Тэр өөрөө зөвшөөрөх эсвэл татгалзана.', 'They accept or decline themselves.')}</p>
              ) : (
                <>
              <p className="mt-2 text-xs text-muted">
                <DemoTag className="mr-1">{t('Симуляц', 'Simulation')}</DemoTag> {t('Уригдсан хүний өөрийнх нь хариуг загварчлах:', 'Simulate the invitee’s own answer:')}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button size="sm" variant="dark" onClick={() => act(A.respondInvite(inv.id, true))}>
                  <Check className="size-4" aria-hidden /> {t('Зөвшөөрсөн', 'Accepted')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(A.respondInvite(inv.id, false))}>
                  <X className="size-4" aria-hidden /> {t('Татгалзсан', 'Declined')}
                </Button>
              </div>
                </>
              )}
              <button type="button" className="mt-2 inline-flex min-h-9 items-center text-xs font-semibold text-muted underline underline-offset-2" onClick={() => act(A.withdrawInvite(inv.id))}>
                {t('Урилга цуцлах', 'Withdraw invite')}
              </button>
            </li>
          );
        })}
        {Array.from({ length: Math.max(0, EVENT.maxTeamSize - used) }).map((_, i) => (
          <li key={`empty-${i}`} className="flex min-h-12 items-center gap-3 rounded-sm border border-dashed border-line-strong px-3 text-sm text-muted">
            <span aria-hidden className="size-2.5 rounded-[1px] bg-line" /> {t('Сул суудал', 'Open seat')}
          </li>
        ))}
      </ol>
      {recent.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          {t('Татгалзсан', 'Declined')}: {recent.map((i) => byId(state.applicants, i.applicantId)?.displayName).join(', ')}
        </p>
      )}
      <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4">
        <ButtonLink href="/builder/submit" variant="primary" size="sm">
          {t('Төсөл эхлүүлэх', 'Start the project')} <ArrowRight className="size-4" aria-hidden />
        </ButtonLink>
        <Button size="sm" variant="ghost" onClick={() => setLeaving(true)}>
          <LogOut className="size-4" aria-hidden /> {t('Багаас гарах', 'Leave team')}
        </Button>
      </div>
      <ConfirmDialog open={leaving} title={t('Багаас гарах уу?', 'Leave the team?')} confirmLabel={t('Гарах', 'Leave')} onClose={() => setLeaving(false)} onConfirm={() => act(A.leaveTeam())}>
        <p>
          {t(
            `“${t(team.name)}” багаас гарна. Хэрэв та сүүлийн гишүүн бол баг устаж, хүлээгдэж буй урилгууд цуцлагдана.`,
            `You will leave “${t(team.name)}”. If you are the last member, the team is removed and pending invites are cancelled.`,
          )}
        </p>
      </ConfirmDialog>
    </Panel>
  );
}
