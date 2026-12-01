'use client';

import { PackageOpen, ShieldAlert, Utensils } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Button, cx, DemoTag, EmptyState, Metric, Panel, ProgressBar, StatusTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { CONDITIONS } from '@/lib/demo/config';
import { byId, equipmentStock, opsCounts } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { LIVE } from '@/lib/app-mode';
import { A } from '@/lib/demo/actions';

import type { Condition } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';

export function ResourcesDesk() {
  const { t } = useLang();
  return (
    <>
      <PageHeader
        eyebrow={t('Crew · Нөөц', 'Crew · Resources')}
        status={<DemoTag />}
        title={t('Тоног төхөөрөмж, хоол, merch', 'Equipment, meals, merch')}
        lede={t(
          'Arduino, мэдрэгч зэрэг зээлийн бүртгэл (танхимын зээлийн акт батлагдаагүй — жишээ тоо). Нөөц дуусвал олголт автоматаар зогсоно.',
          'Loan records for Arduino kits, sensors and more (the venue loan agreement is not approved — example numbers). Lending stops automatically when stock runs out.',
        )}
      />
      <StoreGate>
        <Desk />
      </StoreGate>
    </>
  );
}

function Desk() {
  const { state, extra } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const stock = equipmentStock(state);
  const [item, setItem] = useState(stock[0]?.id ?? '');
  const [team, setTeam] = useState(state.teams[0]?.id ?? '');
  const [requestId, setRequestId] = useState('');
  const pendingEquipment = extra?.supportDesk?.filter((request) => request.kind === 'equipment' && request.teamId === team && !request.resolved) ?? [];
  const selectedRequest = pendingEquipment.some((request) => request.id === requestId) ? requestId : '';
  const [conditions, setConditions] = useState<Record<string, Condition>>({});
  const active = state.loans.filter((x) => !x.returnedAt);
  const returned = state.loans.filter((x) => x.returnedAt).slice(0, 4);
  const onSite = state.applicants.filter((a) => a.checkIn.checkedInAt && !a.checkIn.checkedOutAt);
  const c = opsCounts(state);
  const selected = stock.find((s) => s.id === item);

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <div className="space-y-6 xl:col-span-8">
        <Panel id="stock" title={t('Нөөц', 'Stock')} eyebrow={t('Жишээ тоо · баталгаажаагүй', 'Example numbers · not confirmed')} bodyClassName="p-0">
          <div className="scroll-region overflow-x-auto" role="region" aria-label={t('Тоног төхөөрөмжийн нөөцийн хүснэгт', 'Equipment stock table')} tabIndex={0}>
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-cream text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold">{t('Төхөөрөмж', 'Item')}</th>
                  <th scope="col" className="px-4 py-2 font-semibold">{t('Боломжтой', 'Available')}</th>
                  <th scope="col" className="w-40 px-4 py-2 font-semibold">{t('Ашиглалт', 'In use')}</th>
                  <th scope="col" className="px-4 py-2 font-semibold">{t('Тэмдэглэл', 'Note')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stock.map((e) => (
                  <tr key={e.id} className={cx(e.available === 0 && 'bg-danger-soft/40')}>
                    <td className="px-4 py-3 font-semibold">
                      {t(e.name)}
                      {e.supervised && (
                        <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-warning">
                          <ShieldAlert className="size-3.5" aria-hidden /> {t('Хяналттай', 'Supervised')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-2xl font-bold tabular-nums tracking-[-0.02em]">{e.available}</span>
                      <span className="text-muted">/{e.total}</span>
                      {e.outOfService > 0 && <span className="ml-2 text-xs text-danger">{t(`${e.outOfService} гэмтэлтэй`, `${e.outOfService} damaged`)}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <ProgressBar value={e.out} max={e.total} label={t(`${t(e.name)} ашиглалт`, `${t(e.name)} usage`)} tone={e.available === 0 ? 'orange' : 'cobalt'} />
                      <span className="mt-1 block text-xs text-muted">{t(`${e.out} зээлд`, `${e.out} on loan`)}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{t(e.note) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel id="loans" title={t('Идэвхтэй зээл', 'Active loans')} eyebrow={t(`${active.length} зээлд`, `${active.length} on loan`)}>
          {active.length === 0 ? (
            <EmptyState icon={<PackageOpen />} title={t('Идэвхтэй зээл алга', 'No active loans')} />
          ) : (
            <ul className="divide-y divide-line rounded-md border border-line bg-white">
              {active.map((loan) => {
                const eq = byId(state.equipment, loan.itemId);
                const tm = byId(state.teams, loan.teamId);
                const cond = conditions[loan.id] ?? 'good';
                return (
                  <li key={loan.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{t(eq?.name ?? '')}</p>
                      <p className="text-sm text-muted">
                        {t(tm?.name ?? '')} · {t('олгосон', 'lent')} <span className="font-mono">{loan.outAt}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`cond-${loan.id}`} className="sr-only">
                        {t('Буцаах үеийн төлөв', 'Condition on return')}
                      </label>
                      <select id={`cond-${loan.id}`} className="input w-auto min-w-0 flex-1 text-sm md:flex-none" value={cond} onChange={(e) => setConditions((x) => ({ ...x, [loan.id]: e.target.value as Condition }))}>
                        {CONDITIONS.map((c2) => (
                          <option key={c2.id} value={c2.id}>
                            {t(c2.label)}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" variant="outline" onClick={() => act(A.returnEquipment(loan.id, cond))}>
                        {t('Буцааж авах', 'Take back')}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {returned.length > 0 && (
            <div className="mt-4">
              <p className="eyebrow mb-2 text-muted">{t('Сүүлд буцаасан', 'Recently returned')}</p>
              <ul className="space-y-1 text-sm">
                {returned.map((loan) => (
                  <li key={loan.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted">{loan.returnedAt}</span>
                    {t(byId(state.equipment, loan.itemId)?.name ?? '')} · {t(byId(state.teams, loan.teamId)?.name ?? '')}
                    <StatusTag tone={loan.conditionIn === 'good' ? 'success' : loan.conditionIn === 'check' ? 'warning' : 'danger'}>{t(CONDITIONS.find((x) => x.id === loan.conditionIn)?.label ?? '')}</StatusTag>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      <div className="space-y-6 xl:col-span-4">
        <Panel id="lend" title={t('Олгох', 'Lend')} eyebrow={t('Нэг үйлдэл', 'One action')}>
          <div className="space-y-4">
            <div>
              <label htmlFor="eq-item" className="field-label text-sm">
                {t('Төхөөрөмж', 'Item')}
              </label>
              <select id="eq-item" className="input mt-1" value={item} onChange={(e) => setItem(e.target.value)}>
                {stock.map((e) => (
                  <option key={e.id} value={e.id}>
                    {t(e.name)} ({t(`${e.available} үлдсэн`, `${e.available} left`)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="eq-team" className="field-label text-sm">
                {t('Баг', 'Team')}
              </label>
              <select id="eq-team" className="input mt-1" value={team} onChange={(e) => setTeam(e.target.value)}>
                {state.teams.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {t(tm.name)}
                  </option>
                ))}
              </select>
            </div>
            {LIVE && pendingEquipment.length > 0 && <label className="field-label">Багийн хүсэлт
              <select className="input mt-1" value={selectedRequest} onChange={(e) => setRequestId(e.target.value)}>
                <option value="">Хүсэлтгүй олгох</option>
                {pendingEquipment.map((request) => <option key={request.id} value={request.id}>{request.message.slice(0, 85)}</option>)}
              </select>
            </label>}
            {selected?.supervised && <p className="rounded-sm bg-warning-soft p-2 text-xs font-semibold text-warning">{t('Зөвхөн насанд хүрсэн хариуцагчийн хяналттай ашиглана.', 'Use only under supervision of a responsible adult.')}</p>}
            <Button variant="primary" className="w-full" onClick={() => act(selectedRequest ? A.live('lendEquipment', { itemId: item, teamId: team, requestId: selectedRequest }) : A.lendEquipment(item, team))} aria-disabled={selected?.available === 0 ? 'true' : undefined}>
              {t('Олгох', 'Lend')}
            </Button>
            {selected?.available === 0 && <p className="text-xs font-semibold text-danger">{t('Нөөц дууссан — олгох боломжгүй.', 'Out of stock — cannot lend.')}</p>}
          </div>
        </Panel>

        <Panel id="meals" title={t('Хоол олголт', 'Meals')} eyebrow={t('Танхимд байгаа', 'On site')} actions={<Utensils className="size-4 text-muted" aria-hidden />}>
          <div className="grid grid-cols-3 gap-3 border-b border-line pb-4">
            <Metric label={t('Өдөр', 'Lunch')} value={c.lunch} />
            <Metric label={t('Орой', 'Dinner')} value={c.dinner} />
            <Metric label="Merch" value={c.merch} />
          </div>
          {onSite.length === 0 ? (
            <p className="pt-4 text-sm text-muted">{t('Танхимд байгаа оролцогч алга.', 'Nobody is on site.')}</p>
          ) : (
            <ul className="scroll-region mt-2 max-h-80 divide-y divide-line overflow-auto" aria-label={t('Хоол олголтын жагсаалт', 'Meal list')}>
              {onSite.map((a) => (
                <li key={a.id} className="flex items-center gap-2 py-2">
                  <span className="flex-1 text-sm font-semibold">{a.displayName}</span>
                  {(['lunch', 'dinner'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={a.checkIn[m]}
                      onClick={() => act(A.setFulfillment(a.id, m, !a.checkIn[m]))}
                      className={cx('btn btn-sm min-w-16 px-2 text-xs', a.checkIn[m] ? 'btn-dark' : 'btn-outline')}
                    >
                      {m === 'lunch' ? t('Өдөр', 'Lunch') : t('Орой', 'Dinner')}
                      {a.checkIn[m] && ' ✓'}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
