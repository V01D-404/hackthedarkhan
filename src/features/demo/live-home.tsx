'use client';

// Live-mode landing inside the platform: who you are, where your application stands, where you can go.
import { ArrowRight, Bell, MailWarning } from 'lucide-react';
import { PortalLink as Link } from '@/components/layout/portal-link';
import { PageHeader, WORKSPACES } from '@/components/layout/platform-shell';
import { Reveal } from '@/components/motion/reveal';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { lifecycleLabel } from '@/features/auth/auth-forms';
import { TicketCard } from '@/features/ticket/ticket-card';
import { currentApplicant } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { l, type L } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

const STATUS: Record<string, { tone: 'info' | 'success' | 'warning' | 'danger'; label: L; next: L }> = {
  review: { tone: 'info', label: l('Зөвшөөрөл шаардлагатай', 'In review'), next: l('Асран хамгаалагчийн зөвшөөрлийн төлөвөө шалгана уу.', 'Organizers are reviewing it.') },
  accepted: { tone: 'success', label: l('Бүртгэгдсэн', 'Accepted'), next: l('Багаа бүрдүүлээд төслөө бэлдээрэй.', 'Build your team and get your project ready.') },
  waitlist: { tone: 'warning', label: l('Хүлээлгэд', 'Waitlisted'), next: l('Суудал гарвал мэдэгдэнэ.', 'We will tell you if a seat opens.') },
  rejected: { tone: 'danger', label: l('Татгалзсан', 'Not accepted'), next: l('Энэ удаад хүлээн аваагүй.', 'Not accepted this time.') },
};

export function LiveHome() {
  const { state, user, extra } = useDemo();
  const { t } = useLang();
  const me = currentApplicant(state);
  if (!user) return null;
  const roles = user.roles;
  const spaces = WORKSPACES.filter((w) => w.id !== 'hub' && (w.roles === 'any' || w.roles.some((r) => roles.includes(r))));
  const st = me ? STATUS[me.status] : null;

  return (
    <>
      <PageHeader eyebrow="Эвентийн хэсэг" status={<StatusTag tone="pending">{t(lifecycleLabel(extra?.lifecycle))}</StatusTag>} title={t(`Сайн уу, ${user.displayName}`, `Hi, ${user.displayName}`)} />
      {!user.emailVerified && (
        <Link href="/account" className="anim-rise mb-6 flex items-center gap-3 rounded-md border border-dashed border-warning bg-warning-soft p-4 font-semibold text-warning">
          <MailWarning className="size-5 shrink-0" aria-hidden />
          {t('Имэйлээ баталгаажуулна уу — өргөдөл илгээхэд шаардлагатай.', 'Verify your email — it is required before you can apply.')}
          <ArrowRight className="ml-auto size-4" aria-hidden />
        </Link>
      )}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <Panel title={t('Өргөдөл', 'Application')} id="my-application" actions={st ? <StatusTag tone={st.tone}>{t(st.label)}</StatusTag> : undefined}>
            {st ? (
              <p className="text-[1.0625rem] leading-7">{t(st.next)}</p>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted">{extra?.applicationsOpen ? t('Та өргөдөл илгээгээгүй байна.', 'You have not applied yet.') : t('Өргөдөл хүлээн авах хугацаа нээгдээгүй.', 'Applications are not open.')}</p>
                {extra?.applicationsOpen && (
                  <Link href="/apply" className="btn btn-primary">
                    {t('Бүртгүүлэх', 'Apply')} <ArrowRight className="size-4" aria-hidden />
                  </Link>
                )}
              </div>
            )}
          </Panel>
          <Reveal as="ul" stagger className="grid gap-3 sm:grid-cols-2">
            {spaces.map((w) => {
              const Icon = w.links[0].icon;
              return (
                <li key={w.id}>
                  <Link href={w.home} className="group flex h-full items-center gap-4 rounded-lg border border-line bg-paper p-5 transition-colors duration-200 hover:border-charcoal">
                    <span className="grid size-11 shrink-0 place-items-center rounded-sm bg-charcoal text-paper transition-colors duration-200 group-hover:bg-orange group-hover:text-charcoal">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="flex-1 font-bold">{t(w.label)}</span>
                    <ArrowRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-1 group-hover:text-charcoal" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </Reveal>
        </div>
        <div className="space-y-6 xl:col-span-5">
          {me && me.ticketToken && <TicketCard applicant={me} />}
          <Panel title={t('Мэдэгдэл', 'Announcements')} id="home-announcements">
            {(extra?.announcements.length ?? 0) === 0 ? (
              <p className="text-sm text-muted">{t('Одоогоор мэдэгдэл алга.', 'No announcements yet.')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {extra!.announcements.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <Bell className="mt-0.5 size-4 shrink-0 text-cobalt" aria-hidden />
                    <div>
                      <p className="text-sm font-semibold">{a.title}</p>
                      <p className="text-sm text-muted">{a.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
