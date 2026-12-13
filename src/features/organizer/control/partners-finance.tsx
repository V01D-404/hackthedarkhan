'use client';

// Sponsors (public only when approved AND published), deliverables and school invitations.
// The budget / expense / funding screens were removed (orgops); their tables and rows stay in the database.
import { Download, Plus, Trash2 } from 'lucide-react';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { Field, formValues, mnt, Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

const csv = (kind: string) => <a className="btn btn-sm btn-outline" href={`/api/export/${kind}`}><Download className="size-3.5" aria-hidden /> CSV</a>;
const del = (run: Run, type: string, id: string, label: string) => <button type="button" className="btn btn-sm btn-ghost" aria-label={label} onClick={() => void run(type, { id })}><Trash2 className="size-3.5" aria-hidden /></button>;

export function PartnersTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const statusLabel: Record<string, string> = { prospect: t('Боломжит', 'Prospect'), contacted: t('Холбогдсон', 'Contacted'), negotiating: t('Хэлэлцэж буй', 'Negotiating'), approved: t('Батлагдсан', 'Approved'), declined: t('Татгалзсан', 'Declined') };
  const schoolStatus: Record<string, string> = { planned: t('Төлөвлөсөн', 'Planned'), invited: t('Урьсан', 'Invited'), confirmed: t('Баталсан', 'Confirmed'), declined: t('Татгалзсан', 'Declined') };
  return (
    <div className="space-y-5">
      <Panel title={t('Ивээн тэтгэгч, түнш', 'Sponsors & partners')} actions={csv('sponsors')} eyebrow={t('Нийтийн сайтад зөвхөн «Батлагдсан» + «Нийтлэх» үед', 'Public only when approved and published')}>
        <form className="mb-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveSponsor', formValues(f)); f.reset(); }}>
          <Field label={t('Нэр', 'Name')} className="lg:col-span-2"><input name="name" className="input" required minLength={2} maxLength={120} /></Field>
          <Field label={t('Түвшин', 'Tier')}><select name="tier" className="input"><option value="main">{t('Гол', 'Main')}</option><option value="partner">{t('Түнш', 'Partner')}</option><option value="in_kind">{t('Бараагаар', 'In-kind')}</option><option value="community">{t('Олон нийт', 'Community')}</option></select></Field>
          <Field label={t('Төлөв', 'Status')}><select name="status" className="input">{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label={t('Амласан (₮)', 'Pledged (₮)')}><input name="pledgedMnt" data-num type="number" min={0} className="input" defaultValue={0} /></Field>
          <Field label={t('Booth', 'Booth')}><input name="booth" className="input" maxLength={40} /></Field>
          <Field label={t('Вэб (https)', 'Website (https)')} className="lg:col-span-2"><input name="website" type="url" className="input" maxLength={300} /></Field>
          <Field label={t('Холбоо барих (дотоод)', 'Contact (internal)')} className="lg:col-span-2"><input name="contact" className="input" maxLength={200} /></Field>
          <Field label={t('Бараагаар', 'In-kind')}><input name="inKind" className="input" maxLength={300} /></Field>
          <label className="inline-flex min-h-11 items-center gap-2 self-end text-sm font-semibold"><input type="checkbox" name="publicVisible" /> {t('Нийтлэх', 'Publish')}</label>
          <input type="hidden" name="note" value="" />
          <button className="btn btn-primary self-end lg:col-span-6 lg:justify-self-start"><Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}</button>
        </form>
        <Table head={[t('Нэр', 'Name'), t('Түвшин', 'Tier'), t('Төлөв', 'Status'), t('Амласан', 'Pledged'), t('Нийтэд', 'Public'), t('Амлалт', 'Deliverables'), '']} empty={t('Ивээн тэтгэгч бүртгээгүй. Батлагдаагүй түншийг нийтэд харуулахгүй.', 'No sponsors yet. Unapproved partners are never shown publicly.')}
          rows={(d.sponsors as any[]).map((sp) => {
            const items = (d.deliverables as any[]).filter((x) => x.sponsorId === sp.id);
            return [
              <span key="n" className="font-semibold">{sp.name}</span>, sp.tier,
              <select key="s" aria-label={t('Төлөв', 'Status')} className="input min-h-9 py-1 text-xs" value={sp.status} onChange={(e) => void run('saveSponsor', { ...pick(sp), status: e.target.value })}>{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>,
              <span key="p" className="font-mono">{mnt(sp.pledgedMnt)}</span>,
              <label key="v" className="inline-flex items-center gap-1 text-xs"><input type="checkbox" checked={sp.publicVisible} onChange={(e) => void run('saveSponsor', { ...pick(sp), publicVisible: e.target.checked })} />{sp.publicVisible && sp.status === 'approved' ? <StatusTag tone="success">{t('Харагдана', 'Visible')}</StatusTag> : <span className="text-muted">{t('Нууц', 'Hidden')}</span>}</label>,
              <div key="d" className="space-y-1 text-xs">
                {items.map((x) => <label key={x.id} className="flex items-center gap-1"><input type="checkbox" checked={x.done} onChange={(e) => void run('saveDeliverable', { id: x.id, sponsorId: sp.id, description: x.description, dueDate: x.dueDate, done: e.target.checked })} />{x.description}{x.dueDate && <span className="text-muted"> · {x.dueDate}</span>}</label>)}
                <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('x')); void run('saveDeliverable', { sponsorId: sp.id, description: v, dueDate: '', done: false }); e.currentTarget.reset(); }}>
                  <input name="x" className="input min-h-8 py-0.5 text-xs" aria-label={t('Шинэ амлалт', 'New deliverable')} placeholder={t('+ амлалт', '+ deliverable')} minLength={2} maxLength={300} required />
                </form>
              </div>,
              del(run, 'deleteSponsor', sp.id, t('Устгах', 'Delete')),
            ];
          })} />
      </Panel>

      <Panel title={t('Сургууль, их сургуулийн урилга', 'School & university invitations')} actions={csv('schools')}>
        <form className="mb-3 grid gap-2 sm:grid-cols-[1fr_140px_140px_1fr_auto]" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveSchool', formValues(f)); f.reset(); }}>
          <Field label={t('Нэр', 'Name')}><input name="name" className="input" required minLength={2} maxLength={160} /></Field>
          <Field label={t('Төрөл', 'Kind')}><select name="kind" className="input"><option value="school">{t('ЕБС', 'School')}</option><option value="university">{t('Их сургууль', 'University')}</option><option value="college">{t('Коллеж', 'College')}</option><option value="other">{t('Бусад', 'Other')}</option></select></Field>
          <Field label={t('Төлөв', 'Status')}><select name="status" className="input">{Object.entries(schoolStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label={t('Хот', 'City')}><input name="city" className="input" maxLength={60} /></Field>
          <input type="hidden" name="contact" value="" /><input type="hidden" name="note" value="" />
          <button className="btn btn-outline self-end"><Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}</button>
        </form>
        <Table head={[t('Нэр', 'Name'), t('Төрөл', 'Kind'), t('Хот', 'City'), t('Төлөв', 'Status'), t('Бүртгүүлсэн', 'Registered'), '']} empty={t('Урилга бүртгээгүй.', 'No invitations tracked.')}
          rows={(d.schools as any[]).map((sc) => [
            <span key="n" className="font-semibold">{sc.name}</span>, sc.kind, sc.city || '—',
            <select key="s" aria-label={t('Төлөв', 'Status')} className="input min-h-9 py-1 text-xs" value={sc.status} onChange={(e) => void run('saveSchool', { id: sc.id, name: sc.name, kind: sc.kind, city: sc.city, contact: sc.contact, note: sc.note, status: e.target.value })}>{Object.entries(schoolStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>,
            <span key="r" className="font-mono">{(d.stats.organization as any[]).find((o) => o.k.toLowerCase() === sc.name.toLowerCase())?.n ?? 0}</span>,
            del(run, 'deleteSchool', sc.id, t('Устгах', 'Delete')),
          ])} />
      </Panel>
    </div>
  );
}

const pick = (sp: any) => ({ id: sp.id, name: sp.name, tier: sp.tier, status: sp.status, publicVisible: sp.publicVisible, website: sp.website, contact: sp.contact, pledgedMnt: sp.pledgedMnt, inKind: sp.inKind, booth: sp.booth, note: sp.note });
