'use client';

// Sponsors (public only when approved AND published), deliverables, school invitations; approved budget,
// planned vs actual expenses and funding. Focused financial tracking — not an accounting system.
import { Download, Plus, Trash2 } from 'lucide-react';
import { Metric, Panel, ProgressBar, StatusTag } from '@/components/ui/primitives';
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

export function FinanceTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const lines: any[] = d.budget;
  const spent = (id: string) => (d.expenses as any[]).filter((x) => x.budgetLineId === id).reduce((s, x) => s + x.amountMnt, 0);
  const planned = lines.filter((x) => x.approved).reduce((s, x) => s + x.plannedMnt, 0);
  const actual = (d.expenses as any[]).reduce((s, x) => s + x.amountMnt, 0);
  const received = (d.funding as any[]).filter((x) => x.status === 'received').reduce((s, x) => s + x.amountMnt, 0);
  const pledged = (d.funding as any[]).filter((x) => x.status === 'pledged').reduce((s, x) => s + x.amountMnt, 0);
  return (
    <div className="space-y-5">
      <p className="rounded-sm border border-dashed border-warning bg-warning-soft p-3 text-sm text-warning">{t('Санал болгож буй төсөв (50/80/120 оролцогч: 7.16/10.3/15.03 сая ₮) нь батлагдаагүй. Энд зөвхөн батлагдсан мөр, бодит зардлыг бүртгэнэ. Нягтлан бодох бүртгэлийн систем биш.', 'Proposed budgets (50/80/120 participants: 7.16/10.3/15.03m ₮) are not approved. Track approved lines and actual spending only. Not an accounting system.')}</p>
      <div className="grid gap-4 rounded-lg border border-line-strong bg-paper p-5 sm:grid-cols-4">
        <Metric label={t('Батлагдсан төсөв', 'Approved budget')} value={mnt(planned)} />
        <Metric label={t('Бодит зардал', 'Actual spend')} value={mnt(actual)} tone="accent" />
        <Metric label={t('Хүлээн авсан', 'Received')} value={mnt(received)} />
        <Metric label={t('Амласан', 'Pledged')} value={mnt(pledged)} tone="muted" />
      </div>
      <Panel title={t('Хэлтсийн төсөв', 'Department budgets')} actions={csv('budget')}>
        <form className="mb-3 grid gap-2 sm:grid-cols-[150px_1fr_150px_auto_auto]" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveBudgetLine', formValues(f)); f.reset(); }}>
          <Field label={t('Хэлтэс', 'Department')}><select name="department" className="input">{['operations', 'marketing', 'technology', 'prizes', 'merch', 'food', 'other'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={t('Зүйл', 'Item')}><input name="item" className="input" required minLength={2} maxLength={160} /></Field>
          <Field label={t('Төлөвлөсөн (₮)', 'Planned (₮)')}><input name="plannedMnt" data-num type="number" min={0} className="input" required /></Field>
          <label className="inline-flex min-h-11 items-center gap-2 self-end text-sm font-semibold"><input type="checkbox" name="approved" /> {t('Батлагдсан', 'Approved')}</label>
          <input type="hidden" name="note" value="" />
          <button className="btn btn-outline self-end"><Plus className="size-4" aria-hidden /></button>
        </form>
        <Table head={[t('Хэлтэс', 'Dept'), t('Зүйл', 'Item'), t('Төлөвлөсөн', 'Planned'), t('Зарцуулсан', 'Spent'), '', '']} empty={t('Төсвийн мөр алга.', 'No budget lines.')}
          rows={lines.map((x) => [x.department, <span key="i">{x.item} {x.approved ? <StatusTag tone="success">{t('Батлагдсан', 'Approved')}</StatusTag> : <StatusTag tone="pending">{t('Санал', 'Proposed')}</StatusTag>}</span>, <span key="p" className="font-mono">{mnt(x.plannedMnt)}</span>, <span key="s" className="font-mono">{mnt(spent(x.id))}</span>, <ProgressBar key="b" value={spent(x.id)} max={x.plannedMnt || 1} label={x.item} tone={spent(x.id) > x.plannedMnt ? 'orange' : 'success'} className="min-w-20" />, del(run, 'deleteBudgetLine', x.id, t('Устгах', 'Delete'))])} />
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t('Зардал', 'Expenses')} actions={csv('expenses')}>
          <form className="mb-3 grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveExpense', formValues(f)); f.reset(); }}>
            <Field label={t('Төсвийн мөр', 'Budget line')}><select name="budgetLineId" data-nullable className="input"><option value="">—</option>{lines.map((x) => <option key={x.id} value={x.id}>{x.department} · {x.item}</option>)}</select></Field>
            <Field label={t('Хэлтэс', 'Department')}><input name="department" className="input" required minLength={2} maxLength={40} /></Field>
            <Field label={t('Тайлбар', 'Description')}><input name="description" className="input" required minLength={2} maxLength={200} /></Field>
            <Field label={t('Дүн (₮)', 'Amount (₮)')}><input name="amountMnt" data-num type="number" min={0} className="input" required /></Field>
            <Field label={t('Огноо', 'Date')}><input name="spentOn" type="date" className="input" /></Field>
            <Field label={t('Баримтын дугаар', 'Receipt ref')}><input name="receiptRef" className="input" maxLength={80} /></Field>
            <button className="btn btn-outline sm:col-span-2 sm:justify-self-start"><Plus className="size-4" aria-hidden /> {t('Зардал бүртгэх', 'Record expense')}</button>
          </form>
          <Table head={[t('Тайлбар', 'Description'), t('Дүн', 'Amount'), t('Огноо', 'Date'), '']} empty={t('Зардал алга.', 'No expenses.')}
            rows={(d.expenses as any[]).map((x) => [x.description, <span key="a" className="font-mono">{mnt(x.amountMnt)}</span>, x.spentOn || '—', del(run, 'deleteExpense', x.id, t('Устгах', 'Delete'))])} />
        </Panel>
        <Panel title={t('Санхүүжилт', 'Funding')} actions={csv('funding')}>
          <form className="mb-3 grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; await run('saveFunding', formValues(f)); f.reset(); }}>
            <Field label={t('Эх үүсвэр', 'Source')}><input name="source" className="input" required minLength={2} maxLength={160} /></Field>
            <Field label={t('Төрөл', 'Kind')}><select name="kind" className="input"><option value="sponsor">{t('Ивээн тэтгэгч', 'Sponsor')}</option><option value="institution">{t('Байгууллага', 'Institution')}</option><option value="grant">{t('Тэтгэлэг', 'Grant')}</option><option value="other">{t('Бусад', 'Other')}</option></select></Field>
            <Field label={t('Төлөв', 'Status')}><select name="status" className="input"><option value="pledged">{t('Амласан', 'Pledged')}</option><option value="received">{t('Хүлээн авсан', 'Received')}</option></select></Field>
            <Field label={t('Дүн (₮)', 'Amount (₮)')}><input name="amountMnt" data-num type="number" min={0} className="input" required /></Field>
            <input type="hidden" name="note" value="" />
            <button className="btn btn-outline sm:col-span-2 sm:justify-self-start"><Plus className="size-4" aria-hidden /> {t('Нэмэх', 'Add')}</button>
          </form>
          <Table head={[t('Эх үүсвэр', 'Source'), t('Төлөв', 'Status'), t('Дүн', 'Amount'), '']} empty={t('Санхүүжилт бүртгээгүй.', 'No funding recorded.')}
            rows={(d.funding as any[]).map((x) => [x.source, x.status, <span key="a" className="font-mono">{mnt(x.amountMnt)}</span>, del(run, 'deleteFunding', x.id, t('Устгах', 'Delete'))])} />
        </Panel>
      </div>
    </div>
  );
}
