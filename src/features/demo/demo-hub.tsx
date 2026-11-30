'use client';

import { ArrowRight, CheckCircle2, Circle, Gavel, Globe, LayoutDashboard, Play, QrCode, ShieldAlert, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DemoResetButton, PageHeader } from '@/components/layout/platform-shell';
import { cx, DemoTag, Panel, StatusTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { EVENT, TOUR_STEPS } from '@/lib/demo/config';
import { currentApplicant, opsCounts, projectOfTeam, teamOf } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { setTour } from '@/lib/demo/transitions';
import type { DemoState } from '@/lib/demo/types';
import { l } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

function stepDone(s: DemoState, i: number): boolean {
  const me = currentApplicant(s);
  const team = teamOf(s, me);
  switch (i) {
    case 1:
      return !!me;
    case 2:
      return !!team && team.memberIds.length >= 2;
    case 3:
      return !!me?.checkIn.checkedInAt;
    case 4:
      return projectOfTeam(s, team?.id)?.status === 'submitted';
    case 5: {
      const p = projectOfTeam(s, team?.id);
      return !!p && s.scores.some((x) => x.projectId === p.id && x.status === 'locked');
    }
    default:
      return false;
  }
}

const ROLES = [
  { href: '/', icon: Globe, title: l('Олон нийт', 'Public'), text: l('Брэнд, чиглэл, хуваарь, merch, FAQ, төслийн галерей.', 'Brand, tracks, schedule, merch, FAQ, project gallery.') },
  { href: '/apply', icon: UserPlus, title: l('Өргөдөл гаргагч', 'Applicant'), text: l('Бэлэн зохиомол профайлаар 4 алхамт бүртгэлийн загвар.', 'A 4-step application mock-up with a preset fictional profile.') },
  { href: '/builder', icon: Users, title: l('Builder', 'Builder'), text: l('QR тасалбар, баг бүрдүүлэх, төсөл илгээх.', 'QR ticket, team building, project submission.') },
  { href: '/crew/check-in', icon: QrCode, title: l('Crew', 'Crew'), text: l('QR check-in, давхар оролт, merch, хоол, тоног төхөөрөмж.', 'QR check-in, duplicate entries, merch, meals, equipment.') },
  { href: '/judge', icon: Gavel, title: l('Шүүгч', 'Judge'), text: l('5 шалгуурт хүний үнэлгээ, татгалзах, түгжих.', 'Human scoring on 5 criteria, recusal, locking.') },
  { href: '/organizer', icon: LayoutDashboard, title: l('Зохион байгуулагч', 'Organizer'), text: l('Нэг төлөвөөс гаргасан тоо, батлах шат, аудит.', 'Numbers from one state, approval gates, audit.') },
];

export function DemoHub() {
  const { state, run } = useDemo();
  const { t } = useLang();
  const router = useRouter();
  const c = opsCounts(state);
  const start = (step = 0) => {
    run((s) => setTour(s, true, step));
    router.push(TOUR_STEPS[step].href);
  };

  return (
    <>
      <PageHeader
        eyebrow={t('Demo төв', 'Demo hub')}
        status={<DemoTag />}
        title={t('5 минутын платформын аялал', 'The 5-minute platform tour')}
        lede={t('Нэг браузер, нэг төхөөрөмж дээр бүхэлдээ ажиллана. Дүр солих нь нэвтрэлт биш — уулзалтад зориулсан симуляц. Бүх нэр, тоо, төсөл зохиомол.', 'Runs entirely in one browser on one device. Switching roles is not a login — it is a simulation for the meeting. Every name, number and project is fictional.')}
        actions={
          <>
            <StoreGate lines={1}>
              {state.tour.active ? (
                <button type="button" className="btn btn-lg btn-primary" onClick={() => start(state.tour.step)}>
                  <Play className="size-5" aria-hidden /> {t('Аялал үргэлжлүүлэх', 'Continue tour')} · {state.tour.step + 1}/{TOUR_STEPS.length}
                </button>
              ) : (
                <button type="button" className="btn btn-lg btn-primary" onClick={() => start(0)}>
                  <Play className="size-5" aria-hidden /> Аялал эхлүүлэх
                </button>
              )}
            </StoreGate>
            <Link href="/organizer" className="btn btn-lg btn-outline">
              <LayoutDashboard className="size-5" aria-hidden /> {t('Админы туршилтын самбар', 'Organizer demo dashboard')}
            </Link>
            <Link href="/stage" className="btn btn-lg btn-outline">{t('Туршилтын тайз', 'Demo stage')}</Link>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-7" title={t('Аяллын дараалал', 'Tour sequence')} eyebrow="Homepage → Application → Team → QR → Submit → Judge → Organizer" id="tour-steps">
          <StoreGate>
            <ol className="relative">
              {TOUR_STEPS.map((step, i) => {
                const done = stepDone(state, i);
                const current = state.tour.active && state.tour.step === i;
                return (
                  <li key={step.href} className="relative grid grid-cols-[40px_1fr] gap-x-4 pb-5 last:pb-0">
                    {i < TOUR_STEPS.length - 1 && <span aria-hidden className={cx('absolute top-10 bottom-0 left-[19px] w-0.5', done ? 'bg-charcoal' : 'bg-line')} />}
                    <span className={cx('relative z-10 grid size-10 place-items-center rounded-sm font-mono text-sm font-bold', current ? 'bg-orange text-charcoal' : done ? 'bg-charcoal text-paper' : 'border-2 border-line-strong bg-paper text-muted')}>
                      {i + 1}
                    </span>
                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-bold">
                          {t(step.title)} <span className="font-normal text-muted">· {t(step.role)}</span>
                        </p>
                        <p className="text-sm leading-6 text-muted">{t(step.proves)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {done ? (
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                            <CheckCircle2 className="size-4" aria-hidden /> {t('Хийгдсэн', 'Done')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-sm text-muted">
                            <Circle className="size-4" aria-hidden /> {i === 0 || i === 6 ? t('Үзүүлэх', 'Show') : t('Хүлээгдэж буй', 'Pending')}
                          </span>
                        )}
                        <button type="button" onClick={() => start(i)} className="btn btn-sm btn-ghost" aria-label={t(`${i + 1}-р алхам руу очих: ${step.title.mn}`, `Go to step ${i + 1}: ${step.title.en}`)}>
                          {t('Очих', 'Go')} <ArrowRight className="size-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </StoreGate>
        </Panel>

        <div className="space-y-6 xl:col-span-5">
          <Panel title={t('Энэ юуг харуулах вэ', 'What this shows')} eyebrow={t('Шударга тайлбар', 'Honest note')} tone="dark">
            <ul className="space-y-3 text-[0.9375rem] leading-6 text-on-dark-muted">
              <li className="flex gap-3">
                <ShieldAlert className="mt-0.5 size-5 shrink-0 text-orange" aria-hidden />
                <span>
                  <strong className="text-on-dark">{t('Бодит бүртгэл нээгдээгүй.', 'Real registration is not open.')}</strong>{' '}
                  {t('Ямар ч хувийн мэдээлэл, холбоо барих хаяг, гарын үсэг цуглуулахгүй.', 'No personal data, contact details or signatures are collected.')}
                </span>
              </li>
              <li className="flex gap-3">
                <ShieldAlert className="mt-0.5 size-5 shrink-0 text-orange" aria-hidden />
                <span>
                  <strong className="text-on-dark">{t('Сервер, өгөгдлийн сан, AI API байхгүй.', 'No server, database or AI API.')}</strong>{' '}
                  {t('Бүх төлөв энэ браузерын localStorage-д.', 'All state lives in this browser’s localStorage.')}
                </span>
              </li>
              <li className="flex gap-3">
                <ShieldAlert className="mt-0.5 size-5 shrink-0 text-orange" aria-hidden />
                <span>
                  <strong className="text-on-dark">{t('Олон төхөөрөмжийн синк байхгүй.', 'No multi-device sync.')}</strong>{' '}
                  {t('Бүх үзүүлэлтийг нэг браузерт хийнэ.', 'Every demonstration happens in one browser.')}
                </span>
              </li>
            </ul>
          </Panel>

          <Panel title={t('Одоогийн demo төлөв', 'Current demo state')} eyebrow={t('Нэг эх сурвалжаас тооцоолсон', 'Computed from one source')}>
            <StoreGate lines={2}>
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="eyebrow text-muted">{t('DEMO бүртгэл', 'DEMO registrations')}</dt>
                  <dd className="font-display text-4xl font-extrabold tabular-nums">{c.demoApplications}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-muted">{t('Бодит бүртгэл', 'Real registrations')}</dt>
                  <dd className="font-display text-4xl font-extrabold text-muted tabular-nums">{EVENT.liveRegistrations}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-muted">Check-in (DEMO)</dt>
                  <dd className="font-display text-4xl font-extrabold tabular-nums">{c.checkedIn}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-muted">{t('Илгээсэн төсөл', 'Submitted projects')}</dt>
                  <dd className="font-display text-4xl font-extrabold tabular-nums">{c.projectsSubmitted}</dd>
                </div>
              </dl>
              <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">{t('Сэргээвэл ижил анхны өгөгдөл рүү буцна.', 'Resetting returns to the same starting data.')}</p>
                <DemoResetButton variant="button" className="btn-sm" />
              </div>
            </StoreGate>
          </Panel>
        </div>
      </div>

      <section aria-labelledby="roles-h" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h2 id="roles-h" className="font-display text-3xl font-extrabold uppercase">
            {t('Дүрээр шууд орох', 'Jump in by role')}
          </h2>
          <StatusTag tone="neutral">{t('Нэвтрэлт биш', 'Not a login')}</StatusTag>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ROLES.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="group flex h-full items-start gap-4 rounded-lg border border-line bg-paper p-5 transition-colors hover:border-charcoal">
                <span className="grid size-11 shrink-0 place-items-center rounded-sm bg-cobalt text-white">
                  <r.icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 font-bold">
                    {t(r.title)}
                    <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-charcoal" aria-hidden />
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{t(r.text)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
