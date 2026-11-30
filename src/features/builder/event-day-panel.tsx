'use client';

// Live participant extras: Tarvaga greeting with one obvious next action, team code and table, event-day
// matching (opt-in after check-in, review suggestion, accept/decline), certificates, community links and
// withdrawable optional consents. Reads GET /api/ops/me; writes through named server actions.
import { Award, Check, Copy, ExternalLink, MapPin, Sparkles, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { cx, Panel, SkillTag, StatusTag } from '@/components/ui/primitives';
import type { Skill } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';
import { useOps, useRun } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function EventDayPanel({ hasProject, submitted }: { hasProject: boolean; submitted: boolean }) {
  const { t, lang } = useLang();
  const { data, reload } = useOps<any>('me', 15_000);
  const run = useRun(reload);
  if (!data?.application) return null;
  const a = data.application;
  const s = data.suggestion;
  const mine = s?.members.find((m: any) => m.me);

  const next = s && !mine?.answer
    ? { label: t('Санал болгосон багаа хараад шийднэ үү', 'Review your suggested team'), href: '#matching' }
    : data.checkedIn && !data.team && !a.matchOptIn
      ? { label: t('Баг бүрдүүлэлтэд нэгдэх', 'Join event-day team formation'), href: '#matching' }
      : !data.team
        ? { label: t('Баг бүрдүүлэх эсвэл нэгдэх', 'Create or join a team'), href: '/builder/team' }
        : !hasProject
          ? { label: t('Төслийн ноорог эхлүүлэх', 'Start your project draft'), href: '/builder/submit' }
          : !submitted
            ? { label: t('Төслөө хугацаанаас өмнө илгээх', 'Submit before the deadline'), href: '/builder/submit' }
            : { label: t('Бэлэн! Expo-д бэлтгэ', 'All set — get ready for the Expo'), href: '#schedule' };

  return (
    <div className="space-y-6">
      <section aria-label={t('Тарвагын мэндчилгээ', 'Tarvaga greeting')} className="relative overflow-hidden rounded-lg border-2 border-charcoal bg-orange">
        <div className="grid grid-cols-[76px_1fr] items-end gap-x-3 sm:grid-cols-[120px_1fr_auto] sm:items-center">
          <Image src="/brand/mascot_transparent_derived.webp" alt="" width={120} height={120} className="-mb-1 ml-2 h-auto w-[72px] self-end sm:mx-auto sm:w-28" priority={false} />
          <div className="py-3 pr-4 sm:py-4 sm:pr-0">
            <p className="eyebrow text-charcoal/70">{t('Тарвага хэлж байна', 'Tarvaga says')}</p>
            <p className="font-display text-xl leading-tight font-black text-charcoal uppercase sm:text-2xl">{next.label}</p>
          </div>
          <Link href={next.href} className="btn btn-dark col-span-2 mx-4 mb-4 sm:col-span-1 sm:mx-5 sm:mb-0">{t('Явах', 'Go')} →</Link>
        </div>
      </section>

      {data.team && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-charcoal bg-white px-4 py-3 text-sm">
          <span className="font-bold">{data.team.name}</span>
          {data.team.formedBy === 'matching' && <StatusTag tone="info"><Sparkles className="size-3" aria-hidden /> {t('Эвентийн өдөр бүрдсэн', 'Formed on the day')}</StatusTag>}
          {data.team.table && <span className="inline-flex items-center gap-1 font-mono"><MapPin className="size-4" aria-hidden /> {t('Ширээ', 'Table')} {data.team.table}</span>}
          {data.team.joinCode && (
            <button type="button" className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-dashed border-charcoal px-2 font-mono text-sm font-bold" onClick={() => void navigator.clipboard?.writeText(data.team.joinCode)} aria-label={t(`Багийн код ${data.team.joinCode} хуулах`, `Copy team code ${data.team.joinCode}`)}>
              {data.team.joinCode} <Copy className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}

      {(s || (data.checkedIn && !data.team)) && (
        <Panel id="matching" title={t('Эвентийн өдрийн баг бүрдүүлэлт', 'Event-day team formation')} eyebrow={t('Хэнийг ч албадахгүй', 'Nobody is forced')}>
          {s ? (
            <div className="anim-rise">
              <p className="text-sm text-muted">{t('Таны ур чадварт нийцэх баг. Бүгд зөвшөөрвөл баг бүрдэж, ширээ, төслийн ажлын талбар нээгдэнэ.', 'A team that complements your skills. If everyone accepts, the team forms and gets a table and project workspace.')}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {s.members.map((m: any, i: number) => (
                  <li key={i} className={cx('rounded-md border p-3', m.me ? 'border-orange bg-orange/10' : 'border-charcoal bg-white')}>
                    <p className="flex items-center justify-between font-bold">{m.name}{m.me && t(' (та)', ' (you)')}
                      <span className={cx('font-mono text-[11px]', m.answer === 'accept' ? 'text-success' : 'text-muted')}>{m.answer === 'accept' ? t('Зөвшөөрсөн', 'Accepted') : t('Хүлээгдэж буй', 'Pending')}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap gap-1">{m.skills.map((k: string) => <SkillTag key={k} skill={k as Skill} />)}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded-sm bg-cream p-2 text-xs">{lang === 'mn' ? s.rationaleMn : s.rationaleEn}</p>
              {!mine?.answer && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => void run('respondMatch', { proposalId: s.id, accept: true })}><Check className="size-4" aria-hidden /> {t('Зөвшөөрөх', 'Accept')}</button>
                  <button type="button" className="btn btn-outline" onClick={() => void run('respondMatch', { proposalId: s.id, accept: false })}><X className="size-4" aria-hidden /> {t('Татгалзах', 'Decline')}</button>
                </div>
              )}
            </div>
          ) : (
            <label className="choice">
              <input type="checkbox" checked={a.matchOptIn} onChange={(e) => void run('setMatchOptIn', { optIn: e.target.checked })} />
              <span><span className="font-semibold">{t('Намайг баг бүрдүүлэлтэд оруулаарай', 'Include me in team formation')}</span>
                <span className="mt-0.5 block text-sm text-muted">{t('Зохион байгуулагч эхлүүлэхэд ижил чиглэл, насны бүлгийн оролцогчдоос санал гарна. Та зөвшөөрөх эсвэл татгалзана.', 'When organizers start it, you get a suggestion from your category and age cohort. You accept or decline.')}</span></span>
            </label>
          )}
        </Panel>
      )}

      {(data.certificates.length > 0 || data.links.teams || data.links.discord) && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.certificates.length > 0 && (
            <Panel title={t('Гэрчилгээ', 'Certificates')}>
              <ul className="space-y-2">{data.certificates.map((c: any) => (
                <li key={c.code}><Link className="link-underline inline-flex items-center gap-2 font-semibold" href={`/certificates?code=${c.code}`}><Award className="size-4 text-orange-ink" aria-hidden />{c.kind === 'grand' ? 'Grand Prize' : c.kind === 'category' ? t('Чиглэлийн ялагч', 'Category winner') : t('Оролцооны гэрчилгээ', 'Participation')}</Link> <span className="font-mono text-xs text-muted">{c.code}</span></li>
              ))}</ul>
            </Panel>
          )}
          {(data.links.teams || data.links.discord) && (
            <Panel title={t('Багийн харилцаа', 'Team communication')}>
              <div className="flex flex-wrap gap-2">
                {data.links.teams && <a className="btn btn-outline" href={data.links.teams} target="_blank" rel="noopener noreferrer">Microsoft Teams <ExternalLink className="size-3.5" aria-hidden /></a>}
                {data.links.discord && <a className="btn btn-outline" href={data.links.discord} target="_blank" rel="noopener noreferrer">Discord <ExternalLink className="size-3.5" aria-hidden /></a>}
              </div>
              <p className="mt-2 text-xs text-muted">{t('Платформын насны шаардлагыг хангасан тохиолдолд л нэгдэнэ. Хувийн мессеж бус, албан ёсны суваг.', 'Join only if you meet the platform’s age rules. Official channels, not private messaging.')}</p>
            </Panel>
          )}
        </div>
      )}

      <Panel title={t('Миний сонголтот зөвшөөрөл', 'My optional consents')} eyebrow={t('Хүссэн үедээ өөрчилнө', 'Change any time')}>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="choice"><input type="checkbox" checked={a.mediaConsent} onChange={(e) => void run('setOptionalConsents', { mediaConsent: e.target.checked, expoPermission: a.expoPermission })} /><span className="font-semibold">{t('Зураг, видеонд харагдах', 'Appear in photos and video')}</span></label>
          <label className="choice"><input type="checkbox" checked={a.expoPermission} onChange={(e) => void run('setOptionalConsents', { mediaConsent: a.mediaConsent, expoPermission: e.target.checked })} /><span className="font-semibold">{t('Төслийг нийтийн Expo-д', 'Project in the public Expo')}</span></label>
        </div>
      </Panel>
    </div>
  );
}
