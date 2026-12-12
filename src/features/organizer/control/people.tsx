'use client';

// Registrations, guardian consent verification, participation statistics, CSV export.
import { Download, ShieldCheck } from 'lucide-react';
import { Panel, ProgressBar, StatusTag, TrackTag } from '@/components/ui/primitives';
import type { CategoryId } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';
import { Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

export function PeopleTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const regs: any[] = d.registrations;
  const byApp = new Map(regs.map((r) => [r.id, r]));
  const pending = (d.guardians as any[]).filter((g) => !g.verified && !g.withdrawn);
  const stat = (rows: { k: string; n: number }[], title: string) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return (
      <Panel title={title}>
        {rows.length ? <ul className="space-y-2 text-sm">{rows.slice(0, 10).map((r) => (
          <li key={r.k}><div className="flex justify-between gap-2"><span className="truncate">{r.k}</span><span className="font-mono font-bold">{r.n}</span></div><ProgressBar value={r.n} max={max} label={r.k} tone="orange" className="mt-1" /></li>
        ))}</ul> : <p className="text-sm text-muted">{t('Өгөгдөл алга.', 'No data yet.')}</p>}
      </Panel>
    );
  };
  return (
    <div className="space-y-5">
      <Panel title={t('Хувийн мэдээлэлгүй оролцох хүсэлтүүд', 'Participation requests without personal details')}>
        <Table head={[t('Чиглэл', 'Track'), t('Хүсэлт', 'Requests'), t('Мэдүүлсэн хүний тоо', 'Proposed people')]} empty={t('Хүсэлт хараахан алга.', 'No requests yet.')}
          rows={(d.anonymousIntake ?? []).map((row: { track: string; requests: number; people: number }) => [<TrackTag key="track" id={row.track as CategoryId} />, row.requests, row.people])} />
        <p className="mt-2 text-xs text-muted">{t('Эдгээр тоо баталгаажсан оролцогч, суудлын тоо биш.', 'These are not confirmed participant or seat counts.')}</p>
      </Panel>
      <Panel title={t('Асран хамгаалагчийн зөвшөөрөл — баталгаажуулах', 'Guardian consent — to verify')} eyebrow={t('Суудал зөвхөн баталгаажсаны дараа шалгагдана', 'Seats are checked only after verification')}>
        <Table head={[t('Оролцогч', 'Participant'), t('Асран хамгаалагч', 'Guardian'), t('Холбоосоор', 'By link'), t('Баталгаажуулах', 'Verify')]} empty={t('Хүлээгдэж буй зөвшөөрөл алга.', 'No consents waiting.')}
          rows={pending.map((g) => [
            <span key="n" className="font-semibold">{byApp.get(g.app)?.displayName ?? '—'} <span className="font-mono text-xs text-muted">{byApp.get(g.app)?.band}</span></span>,
            <span key="g">{g.name} · {g.relation}<br /><span className="font-mono text-xs text-muted">{g.email}</span></span>,
            g.confirmed ? <StatusTag key="c" tone="success">{t('Зөвшөөрсөн', 'Confirmed')}</StatusTag> : <StatusTag key="c" tone="pending">{t('Хүлээгдэж буй', 'Waiting')}</StatusTag>,
            <div key="v" className="flex flex-wrap gap-1">
              <button type="button" className="btn btn-sm btn-primary" disabled={!g.confirmed} onClick={() => void run('verifyGuardian', { applicantId: g.app, method: 'email_link' })} title={t('Утсаар холбогдож баталгаажуулсны дараа', 'After a call-back to the guardian')}><ShieldCheck className="size-3.5" aria-hidden /> {t('Холбоос + утас', 'Link + call')}</button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => void run('verifyGuardian', { applicantId: g.app, method: 'written' })}>{t('Бичгээр', 'Written form')}</button>
            </div>,
          ])} />
        <p className="mt-2 text-xs text-muted">{t('Баталгаажуулалт нь хууль ёсны цахим гарын үсэг биш: зохион байгуулагч асран хамгаалагчтай тусад нь холбогдсон эсвэл бичгээр авсан баримтыг шалгасныг тэмдэглэнэ. Баталгаажмагц суудал байвал оролцогч автоматаар бүртгэгдэнэ.', 'This is not a certified e-signature: it records that an organizer separately reached the guardian or checked a signed form. On verification the participant is registered automatically if seats remain.')}</p>
      </Panel>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stat(d.stats.education, t('Сургалтын байдал', 'Education'))}
        {stat(d.stats.organization, t('Сургууль, байгууллага', 'Schools & organizations'))}
        {stat(d.stats.province, t('Аймаг, хот', 'Province'))}
        {stat(d.stats.size, t('Футболкийн хэмжээ', 'T-shirt sizes'))}
      </div>

      <Panel title={t('Бүртгэлүүд', 'Registrations')} actions={<a className="btn btn-sm btn-outline" href="/api/export/registrations"><Download className="size-3.5" aria-hidden /> CSV</a>}>
        <Table head={[t('Нэр', 'Name'), t('Төлөв', 'Status'), t('Чиглэл', 'Track'), t('Нас', 'Band'), t('Сургууль', 'School'), t('Байршил', 'Location'), t('Зураг/Expo', 'Media/Expo')]} empty={t('Бүртгэл алга.', 'No registrations.')}
          rows={regs.map((r) => [
            <span key="n"><span className="font-semibold">{r.displayName}</span>{r.legalName && <span className="block text-xs text-muted">{r.legalName}</span>}</span>,
            <StatusTag key="s" tone={r.status === 'accepted' ? 'success' : r.status === 'withdrawn' ? 'danger' : 'pending'}>{({ accepted: t('Бүртгэгдсэн', 'Registered'), review: t('Хүлээгдэж буй', 'Pending'), waitlist: t('Хүлээлгэд', 'Waitlist'), withdrawn: t('Цуцлагдсан', 'Withdrawn'), rejected: t('Татгалзсан', 'Rejected') } as Record<string, string>)[r.status] ?? r.status}</StatusTag>,
            <TrackTag key="t" id={r.track as CategoryId} />, r.band, `${r.organization}${r.grade ? ` · ${r.grade}` : ''}`, `${r.province}${r.travel === 'travelling' ? ' ✈' : ''}`, `${r.media ? '📷' : '—'} / ${r.expo ? '✓' : '—'}`,
          ])} />
        <p className="mt-2 text-xs text-muted">{t('Эрүүл мэнд, яаралтай холбоо барих, асран хамгаалагчийн утас энд болон CSV-д гарахгүй — зөвхөн үүрэг бүхий ажилтны хэсэгт.', 'Health, emergency and guardian phone data never appear here or in CSV — only in duty-scoped crew views.')}</p>
      </Panel>
    </div>
  );
}
