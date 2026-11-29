'use client';

// Incidents (restricted), venue tables and seating, merchandise stock, run-of-show schedule.
import { Plus, Trash2 } from 'lucide-react';
import { useDemo } from '@/lib/demo/store';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { Field, formValues, Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

export function IncidentForm({ run }: { run: Run }) {
  const { t } = useLang();
  return (
    <form className="grid gap-3 sm:grid-cols-[140px_160px_1fr]" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('reportIncident', formValues(f)); f.reset(); }}>
      <Field label={t('Ноцтой байдал', 'Severity')}><select name="severity" className="input"><option value="low">{t('Бага', 'Low')}</option><option value="medium">{t('Дунд', 'Medium')}</option><option value="high">{t('Өндөр', 'High')}</option></select></Field>
      <Field label={t('Төрөл', 'Category')}><select name="category" className="input"><option value="safety">{t('Аюулгүй байдал', 'Safety')}</option><option value="health">{t('Эрүүл мэнд', 'Health')}</option><option value="conduct">{t('Ёс зүй', 'Conduct')}</option><option value="property">{t('Эд хөрөнгө', 'Property')}</option><option value="other">{t('Бусад', 'Other')}</option></select></Field>
      <Field label={t('Товч', 'Summary')}><input name="summary" className="input" required minLength={5} maxLength={160} /></Field>
      <Field label={t('Дэлгэрэнгүй (нэр, холбоо барих мэдээллийг шаардлагагүй бол бичихгүй)', 'Details (avoid names and contact data unless needed)')} className="sm:col-span-3"><textarea name="detail" className="input" rows={2} maxLength={2000} /></Field>
      <button className="btn btn-primary sm:col-span-3 sm:justify-self-start">{t('Тохиолдол бүртгэх', 'Report incident')}</button>
    </form>
  );
}

export function OperationsTab({ d, run }: { d: any; run: Run }) {
  const { t, lang } = useLang();
  const { state } = useDemo();
  const teams = state.teams;
  return (
    <div className="space-y-5">
      <Panel title={t('Тохиолдол (хязгаарлагдсан)', 'Incidents (restricted)')} eyebrow={t('Зөвхөн зохион байгуулагч ба аюулгүй байдлын үүрэгтэй ажилтан', 'Organizers and the safety duty only')}>
        <IncidentForm run={run} />
        <ul className="mt-4 space-y-2">
          {(d.incidents as any[]).map((i) => (
            <li key={i.id} className="rounded-md border border-line bg-white p-3 text-sm">
              <p className="flex flex-wrap items-center gap-2"><StatusTag tone={i.severity === 'high' ? 'danger' : i.severity === 'medium' ? 'warning' : 'neutral'}>{i.severity}</StatusTag><span className="font-mono text-xs text-muted">{i.category} · {i.at}</span><span className="font-semibold">{i.summary}</span><span className="ml-auto"><StatusTag tone={i.status === 'open' ? 'pending' : 'success'}>{i.status}</StatusTag></span></p>
              {i.detail && <p className="mt-1 whitespace-pre-wrap text-muted">{i.detail}</p>}
              {i.status === 'open' ? (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run('resolveIncident', { incidentId: i.id, resolution: String(new FormData(e.currentTarget).get('r')) }); }}>
                  <input name="r" className="input flex-1" aria-label={t('Шийдвэр', 'Resolution')} placeholder={t('Хэрхэн шийдвэрлэсэн', 'How it was resolved')} minLength={5} maxLength={1000} required />
                  <button className="btn btn-sm btn-dark">{t('Шийдвэрлэх', 'Resolve')}</button>
                </form>
              ) : <p className="mt-1 text-xs text-success">{i.resolution}</p>}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t('Ширээ, суудал', 'Tables & seating')}>
          <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveTable', formValues(f)); f.reset(); }}>
            <Field label={t('Ширээ', 'Label')}><input name="label" className="input w-24" required maxLength={20} placeholder="A1" /></Field>
            <Field label={t('Бүс', 'Zone')}><input name="zone" className="input w-32" maxLength={40} /></Field>
            <Field label={t('Суудал', 'Seats')}><input name="seats" data-num className="input w-20" type="number" min={1} max={12} defaultValue={4} /></Field>
            <button className="btn btn-outline"><Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}</button>
          </form>
          <Table head={[t('Ширээ', 'Table'), t('Бүс', 'Zone'), t('Баг', 'Team'), '']} empty={t('Ширээ нэмээгүй.', 'No tables yet.')}
            rows={(d.tables as any[]).map((tb) => {
              return [
                <span key="l" className="font-mono font-bold">{tb.label}</span>, tb.zone || '—',
                <select key="t" aria-label={t('Баг оноох', 'Assign team')} className="input min-h-9 py-1 text-xs" defaultValue="" onChange={(e) => e.target.value && void run('assignTable', { teamId: e.target.value, tableId: tb.id })}>
                  <option value="">{tb.team ?? t('Баг оноох…', 'Assign a team…')}</option>
                  {teams.map((x) => <option key={x.id} value={x.id}>{typeof x.name === 'string' ? x.name : x.name[lang]}</option>)}
                </select>,
                <button key="d" type="button" className="btn btn-sm btn-ghost" aria-label={t('Устгах', 'Delete')} onClick={() => void run('deleteTable', { id: tb.id })}><Trash2 className="size-3.5" aria-hidden /></button>,
              ];
            })} />
          <p className="mt-2 text-xs text-muted">{t('Эвентийн өдрийн баг бүрдэхэд сул ширээ автоматаар оноогдоно.', 'Event-day teams get a free table automatically.')}</p>
        </Panel>

        <Panel title={t('Merch нөөц', 'Merch stock')}>
          <ul className="space-y-2">
            {(d.merch as any[]).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-40 font-semibold">{m.name}</span>
                <span className="font-mono text-xs text-muted">{t('Олгосон', 'Given')} {m.given}</span>
                <form className="ml-auto flex gap-1" onSubmit={(e) => { e.preventDefault(); void run('setMerchTotal', { itemId: m.id, total: Number(new FormData(e.currentTarget).get('n')) }); }}>
                  <input name="n" type="number" min={0} max={5000} defaultValue={m.total} aria-label={`${m.name} ${t('нөөц', 'stock')}`} className="input min-h-9 w-24 py-1" />
                  <button className="btn btn-sm btn-outline">{t('Хадгалах', 'Save')}</button>
                </form>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">{t('0 = хязгааргүй. Бодит тоо худалдан авалт батлагдсаны дараа.', '0 = unlimited. Enter real counts once purchases are approved.')}</p>
        </Panel>
      </div>

      <Panel title={t('Эвентийн хуваарь', 'Run of show')} eyebrow={t('Тайзны дэлгэц, оролцогчийн самбарт харагдана', 'Shown on the stage display and dashboards')}>
        <form className="mb-3 grid gap-2 sm:grid-cols-[100px_1fr_1fr_80px_auto]" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveScheduleItem', formValues(f)); f.reset(); }}>
          <Field label={t('Цаг', 'Time')}><input name="startsAt" className="input" type="time" required /></Field>
          <Field label="MN"><input name="titleMn" className="input" required minLength={2} maxLength={120} /></Field>
          <Field label="EN"><input name="titleEn" className="input" required minLength={2} maxLength={120} /></Field>
          <Field label="#"><input name="position" data-num className="input" type="number" min={0} max={999} defaultValue={0} /></Field>
          <button className="btn btn-outline self-end"><Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}</button>
        </form>
        <Table head={[t('Цаг', 'Time'), t('Гарчиг', 'Title'), '']} empty={t('Хуваарь оруулаагүй — нийтэд «баталгаажаагүй» гэж харагдана.', 'No schedule yet — shown publicly as unconfirmed.')}
          rows={(d.schedule as any[]).map((x) => [<span key="t" className="font-mono">{x.startsAt}</span>, lang === 'mn' ? x.titleMn : x.titleEn, <button key="d" type="button" className="btn btn-sm btn-ghost" aria-label={t('Устгах', 'Delete')} onClick={() => void run('deleteScheduleItem', { id: x.id })}><Trash2 className="size-3.5" aria-hidden /></button>])} />
      </Panel>
    </div>
  );
}
