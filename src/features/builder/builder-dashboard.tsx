'use client';

import { LIVE } from '@/lib/app-mode';
import { EventDayPanel } from './event-day-panel';
import { ArrowRight, Bell, CheckCircle2, Circle, LifeBuoy, Send, Shirt, UserPlus, Users } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { ASSETS } from '@/components/brand/assets';
import { ConceptLabel } from '@/components/brand/brand';
import { PageHeader } from '@/components/layout/platform-shell';
import { ScheduleTimeline } from '@/components/public/sections';
import { ButtonLink, cx, DemoTag, EmptyState, Panel, ProgressBar, StatusTag, TrackTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { EVENT, SCHEDULE } from '@/lib/demo/config';
import { currentApplicant, membersOf, pendingInvites, projectOfTeam, readiness, teamOf } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { NotificationList } from '@/features/support/support-panel';
import { TarvagaGuide } from '@/features/guide/tarvaga-guide';
import { TicketCard } from '@/features/ticket/ticket-card';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const NOTICES = [
  { t: '08:30', title: l('Нээлт ба аюулгүй ажиллагааны заавар', 'Opening and safety briefing'), body: l('Гол тайзны өмнө цуглана уу. (Жишээ мэдэгдэл)', 'Gather in front of the main stage. (Example notice)') },
  { t: '12:00', title: l('Өдрийн хоол', 'Lunch'), body: l('Харшилтай бол crew-д хэлнэ үү. (Жишээ мэдэгдэл)', 'Tell the crew if you have allergies. (Example notice)') },
  { t: '16:00', title: l('Илгээлт хаагдана', 'Submissions close'), body: l('Ноорог биш, “Илгээх” товчийг дарсан эсэхээ шалгаарай. (Жишээ мэдэгдэл)', 'Make sure you pressed “Submit”, not just saved a draft. (Example notice)') },
];

export function BuilderDashboard() {
  const { state, user } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  return (
    <>
      <TarvagaGuide />
      <Image src={ASSETS.mascot.src} alt="" width={48} height={70} className="mb-2 h-16 w-auto motion-safe:animate-[workshop-arrive_.55s_ease-out]" />
      <PageHeader eyebrow="Бүтээгч" status={LIVE ? undefined : <DemoTag />} title={me || user ? 'Сайн уу, ' + (me?.displayName ?? user?.displayName) : 'Бүтээгчийн самбар'}
        lede={LIVE ? undefined : t('Тасалбар, баг, хуваарь, илгээлт — нэг дор. Бүх мэдээлэл зохиомол, зөвхөн энэ браузерт.', 'Ticket, team, schedule and submission in one place. Everything is fictional and stays in this browser.')} />
      <StoreGate>{me && (!LIVE || me.status === 'accepted') ? <Dashboard /> : <NoApplicant />}</StoreGate>
    </>
  );
}

function NoApplicant() {
  const { t } = useLang();
  return (
    <EmptyState
      icon={<UserPlus />}
      title={LIVE ? t('Та хакатонд бүртгүүлээгүй байна', 'You have not applied yet') : t('Энэ demo сешнд өргөдөл алга', 'No application in this demo session')}
      action={
        <ButtonLink href="/apply" variant="primary">
          {LIVE ? 'Бүртгэлийн төлөв харах' : 'Бүртгэлийн загвар бөглөх'} <ArrowRight className="size-4" aria-hidden />
        </ButtonLink>
      }
    >
      {LIVE ? 'Шаардлага хангасан бүртгэл баталгаажмагц тасалбар бэлэн болно.' : 'Туршилтын бүртгэлээр жишээ тасалбар гарна.'}
    </EmptyState>
  );
}

function Dashboard() {
  const { state, extra } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state)!;
  const team = teamOf(state, me);
  const members = membersOf(state, team);
  const pending = pendingInvites(state, team?.id);
  const project = projectOfTeam(state, team?.id);
  const steps = readiness(state, me, LIVE);
  const done = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <div className="space-y-6 xl:col-span-8">
        {/* Closure: partial progress makes the whole journey legible */}
        <Panel
          title={t('Бүтээгчийн дэвтэр', 'Readiness')}
          eyebrow={t(`${done}/${steps.length} алхам`, `${done}/${steps.length} steps`)}
          id="readiness"
          actions={
            nextStep && (
              <ButtonLink href={nextStep.href} variant="primary" size="sm">
                {t('Дараагийн алхам', 'Next step')} <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            )
          }
        >
          <ProgressBar value={done} max={steps.length} label={t('Бэлэн байдлын явц', 'Readiness progress')} tone="orange" />
          <ol className="mt-5 grid gap-2 sm:grid-cols-5">
            {steps.map((s, i) => (
              <li key={s.id}>
                <Link href={s.href} className={cx('flex h-full items-start gap-2 rounded-md border p-3 text-sm transition-colors hover:border-charcoal', s.done ? 'border-charcoal bg-white' : 'border-dashed border-line-strong')}>
                  {s.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
                  <span className={cx('leading-5', s.done ? 'font-semibold' : 'text-muted')}>
                    <span className="sr-only">{s.done ? t('Хийгдсэн: ', 'Done: ') : t('Хүлээгдэж буй: ', 'Pending: ')}</span>
                    {i + 1}. {t(s.label)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>

        {LIVE && <EventDayPanel hasProject={!!project} submitted={project?.status === 'submitted'} />}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Connectedness: roster chips are the same members shown in /builder/team */}
          <Panel
            title={team ? t(team.name) : t('Баг алга', 'No team')}
            eyebrow={t('Баг', 'Team')}
            id="team"
            actions={
              <ButtonLink href="/builder/team" variant="cobalt" size="sm">
                <Users className="size-4" aria-hidden /> {team ? t('Удирдах', 'Manage') : t('Баг бүрдүүлэх', 'Build a team')}
              </ButtonLink>
            }
          >
            {team ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <TrackTag id={team.category} />
                  <StatusTag tone="neutral">{team.ageBand}</StatusTag>
                  <StatusTag tone={members.length >= EVENT.maxTeamSize ? 'success' : 'info'}>
                    {members.length}/{EVENT.maxTeamSize} {t('гишүүн', 'members')}
                  </StatusTag>
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-2">
                  {Array.from({ length: EVENT.maxTeamSize }).map((_, i) => {
                    const m = members[i];
                    const inv = !m ? pending[i - members.length] : undefined;
                    return (
                      <li key={i} className={cx('flex min-h-12 items-center gap-2 rounded-sm border px-3 text-sm', m ? 'border-charcoal bg-white font-semibold' : 'border-dashed border-line-strong text-muted')}>
                        <span aria-hidden className={cx('size-2 rounded-[1px]', m ? (m.id === me.id ? 'bg-orange' : 'bg-charcoal') : 'bg-line')} />
                        {m ? `${m.displayName}${m.id === me.id ? t(' (та)', ' (you)') : ''}` : inv ? t('Урилга хүлээгдэж буй', 'Invite pending') : t('Сул суудал', 'Open seat')}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="text-sm leading-6 text-muted">{t('Баг үүсгэх, нээлттэй багт нэгдэх эсвэл ур чадвараа нөхөх builder-ийг урих боломжтой.', 'Create a team, join an open one, or invite builders whose skills complement yours.')}</p>
            )}
          </Panel>

          <Panel
            title={t('Төсөл', 'Project')}
            eyebrow={t('Илгээлт', 'Submission')}
            id="project"
            actions={
              <ButtonLink href="/builder/submit" variant="cobalt" size="sm">
                <Send className="size-4" aria-hidden /> {project ? t('Нээх', 'Open') : t('Эхлэх', 'Start')}
              </ButtonLink>
            }
          >
            {project ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <TrackTag id={project.category} />
                  <StatusTag tone={project.status === 'submitted' ? 'success' : 'warning'}>{project.status === 'submitted' ? t(`Илгээсэн ${project.submittedAt}`, `Submitted ${project.submittedAt}`) : t('Ноорог', 'Draft')}</StatusTag>
                </div>
                <p className="mt-3 font-bold">{t(project.title)}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{t(project.solution)}</p>
              </>
            ) : (
              <p className="text-sm leading-6 text-muted">{team ? t('Төслөө ноорог болгон хадгалж, 16:00-оос өмнө илгээнэ (санал).', 'Save your project as a draft and submit it before 16:00 (proposed).') : t('Төсөл илгээхийн тулд эхлээд багтай болно.', 'Join a team first to submit a project.')}</p>
            )}
            {state.submissionsLocked && <StatusTag tone="danger" className="mt-3">{t('Илгээлт хаагдсан (DEMO)', 'Submissions closed (DEMO)')}</StatusTag>}
          </Panel>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Panel title={t('Өдрийн хуваарь', 'Day schedule')} eyebrow={t('Санал · батлагдаагүй', 'Proposed · not approved')} id="schedule">
            <ScheduleTimeline items={SCHEDULE.slice(1, 8)} dense />
            <Link href="/schedule" className="text-sm font-semibold underline underline-offset-4">
              {t('Бүтэн хуваарь', 'Full schedule')}
            </Link>
          </Panel>
          <Panel title={t('Мэдэгдэл', 'Notices')} eyebrow={LIVE ? t('Апп дотор', 'In-app') : t('Жишээ · зөвхөн апп дотор', 'Examples · in-app only')} id="notices">
            <ul className="divide-y divide-line">
              {(LIVE ? (extra?.announcements ?? []).map((a) => ({ t: a.at, title: l(a.title, a.title), body: l(a.body, a.body) })) : NOTICES).map((n) => (
                <li key={n.title.en} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <Bell className="mt-0.5 size-4 shrink-0 text-cobalt" aria-hidden />
                  <div>
                    <p className="text-sm font-semibold">
                      <span className="font-mono text-muted">{n.t}</span> · {t(n.title)}
                    </p>
                    <p className="text-sm text-muted">{t(n.body)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="space-y-6 xl:col-span-4">
        {(!LIVE || me.ticketToken) && <div id="ticket"><TicketCard applicant={me} /></div>}
        <Panel title="Merch" eyebrow={t('Концепц', 'Concept')} id="merch" bodyClassName="p-0">
          <div className="relative">
            <Image src={ASSETS.badges.src} width={ASSETS.badges.w} height={ASSETS.badges.h} alt={t('BUILDER, CREW бэйж ба тарвага стикер — концепц mockup', 'BUILDER and CREW badges and marmot stickers — concept mockup')} sizes="(min-width: 1280px) 30vw, 100vw" className="aspect-[16/9] w-full object-cover" />
            <ConceptLabel className="absolute top-3 left-3" />
          </div>
          <div className="flex items-center justify-between gap-3 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Shirt className="size-4 text-muted" aria-hidden /> {t('Футболк, бэйж, стикер', 'T-shirt, badge, stickers')}
            </p>
            <StatusTag tone={me.checkIn.merch ? 'success' : 'neutral'}>{me.checkIn.merch ? t('Авсан', 'Received') : t('Check-in үед', 'At check-in')}</StatusTag>
          </div>
        </Panel>
        {LIVE && <NotificationList />}
        <Panel title={t('Тусламж', 'Help')} eyebrow={t('Эвентийн өдөр', 'Event day')} id="help">
          {LIVE && <Link href="/builder/help" className="link-underline mb-3 inline-block">Ментор, төхөөрөмж эсвэл тусламж хүсэх</Link>}
          <p className="flex gap-2 text-sm leading-6 text-muted">
            <LifeBuoy className="mt-0.5 size-4 shrink-0 text-cobalt" aria-hidden />
            {t(
              'Тусламж, анхны тусламж, амрах булан check-in ширээний хажууд байрлана (санал). Бага насны оролцогчид зориулсан чат/Discord ашиглахгүй — мэдээлэл апп дотор.',
              'Help, first aid and a quiet corner sit next to the check-in desk (proposed). No chat/Discord is used for young participants — information stays in the app.',
            )}
          </p>
        </Panel>
      </div>
    </div>
  );
}
