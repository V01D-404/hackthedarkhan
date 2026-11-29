'use client';

// Duty-scoped crew view: each volunteer sees only what their assigned duty needs.
import { Lock } from 'lucide-react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useLang } from '@/lib/i18n/lang';
import { OpsState, Table, useOps, useRun } from '@/features/ops/kit';
import { IncidentForm } from '@/features/organizer/control/operations';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function CrewOps() {
  const { t } = useLang();
  return (
    <>
      <PageHeader eyebrow={t('Үйл ажиллагаа', 'Crew')} title={t('Миний үүрэг', 'My duties')} />
      <StoreGate><Body /></StoreGate>
    </>
  );
}

function Body() {
  const { t } = useLang();
  const ops = useOps<any>('crew', 20_000);
  const run = useRun(ops.reload);
  const d = ops.data;
  return (
    <OpsState error={ops.error} loading={!d}>
      {d && (
        <div className="space-y-5">
          <p className="flex flex-wrap items-center gap-2 text-sm">{t('Оноогдсон үүрэг', 'Assigned duties')}: {d.duties.length ? d.duties.map((x: string) => <StatusTag key={x} tone="info">{x}</StatusTag>) : <span className="text-muted">{t('Алга — зохион байгуулагч оноох хүртэл зөвхөн check-in, тусламжийн хүсэлтийг ашиглана.', 'None — until an organizer assigns one, use check-in and help requests.')}</span>}</p>
          <Panel title={t('Тохиолдол мэдээлэх', 'Report an incident')} eyebrow={t('Шууд аюултай бол эхлээд 103/105-д залгана', 'If there is immediate danger, call emergency services first')}><IncidentForm run={run} /></Panel>
          {d.meals && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title={t('Хоолны тоо', 'Meal counts')}>
                <Table head={[t('Сонголт', 'Preference'), t('Тоо', 'Count')]} empty={t('Бүртгэл алга.', 'No registrations.')} rows={d.meals.map((m: any) => [m.pref, <span key="n" className="font-mono font-bold">{m.n}</span>])} />
              </Panel>
              <Panel title={t('Харшил, хоолны хязгаарлалт', 'Allergies & dietary needs')} eyebrow={<span className="inline-flex items-center gap-1"><Lock className="size-3" aria-hidden />{t('Хязгаарлагдсан', 'Restricted')}</span>}>
                <Table head={[t('Нэр', 'Name'), t('Харшил', 'Allergies'), t('Хязгаарлалт', 'Dietary')]} empty={t('Мэдүүлсэн харшил алга.', 'No allergies declared.')} rows={d.allergies.map((a: any) => [a.name, <span key="a" className="font-semibold text-danger">{a.allergies}</span>, a.dietary])} />
              </Panel>
            </div>
          )}
          {d.sizes && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title={t('Футболкийн хэмжээ', 'T-shirt sizes')}><Table head={[t('Хэмжээ', 'Size'), t('Тоо', 'Count')]} empty="—" rows={d.sizes.map((x: any) => [x.size || '—', <span key="n" className="font-mono font-bold">{x.n}</span>])} /></Panel>
              <Panel title={t('Merch нөөц', 'Merch stock')}><Table head={[t('Зүйл', 'Item'), t('Олгосон', 'Given'), t('Нөөц', 'Stock')]} empty="—" rows={d.stock.map((x: any) => [x.name, x.given, x.total || '∞'])} /></Panel>
            </div>
          )}
          {d.handover && (
            <Panel title={t('Насанд хүрээгүй оролцогчийн хүлээлгэн өгөх', 'Minor handover plans')} eyebrow={t('Check-out хийхэд хэн авсныг заавал бичнэ', 'At check-out, record who collected them')}>
              <Table head={[t('Нэр', 'Name'), t('Бүлэг', 'Band'), t('Зохицуулалт', 'Arrangement')]} empty={t('Насанд хүрээгүй оролцогч алга.', 'No minor participants.')} rows={d.handover.map((h: any) => [h.name, h.band, h.arrangement || <span key="m" className="text-danger">{t('Бичээгүй — зохион байгуулагчтай холбогдоно', 'Missing — contact an organizer')}</span>])} />
            </Panel>
          )}
          {d.tables && (
            <Panel title={t('Ширээний хуваарилалт', 'Table plan')}>
              <Table head={[t('Ширээ', 'Table'), t('Бүс', 'Zone'), t('Баг', 'Team')]} empty={t('Ширээ нэмээгүй.', 'No tables yet.')} rows={d.tables.map((x: any) => [<span key="l" className="font-mono font-bold">{x.label}</span>, x.zone || '—', x.team ?? '—'])} />
            </Panel>
          )}
          {d.emergency && (
            <Panel title={t('Яаралтай холбоо барих', 'Emergency contacts')} eyebrow={<span className="inline-flex items-center gap-1"><Lock className="size-3" aria-hidden />{t('Зөвхөн аюулгүй байдлын үүрэг', 'Safety duty only')}</span>}>
              <Table head={[t('Нэр', 'Name'), t('Бүлэг', 'Band'), t('Байгаа', 'On site'), t('Холбоо барих', 'Contact'), t('Утас', 'Phone')]} empty="—" rows={d.emergency.map((e: any) => [e.name, e.band, e.checkedIn ? '✓' : '—', `${e.contact} (${e.relation})`, <a key="p" className="font-mono underline" href={`tel:${e.phone}`}>{e.phone}</a>])} />
            </Panel>
          )}
          {d.incidents && (
            <Panel title={t('Тохиолдлын бүртгэл', 'Incident log')}>
              <ul className="space-y-2">{d.incidents.map((i: any) => (
                <li key={i.id} className="rounded-md border border-line bg-white p-3 text-sm"><p className="flex flex-wrap gap-2"><StatusTag tone={i.severity === 'high' ? 'danger' : 'neutral'}>{i.severity}</StatusTag><span className="font-semibold">{i.summary}</span><span className="ml-auto"><StatusTag tone={i.status === 'open' ? 'pending' : 'success'}>{i.status}</StatusTag></span></p>
                  {i.status === 'open' && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run('resolveIncident', { incidentId: i.id, resolution: String(new FormData(e.currentTarget).get('r')) }); }}><input name="r" className="input flex-1" aria-label={t('Шийдвэр', 'Resolution')} minLength={5} required /><button className="btn btn-sm btn-dark">{t('Шийдвэрлэх', 'Resolve')}</button></form>}
                </li>
              ))}</ul>
            </Panel>
          )}
        </div>
      )}
    </OpsState>
  );
}
