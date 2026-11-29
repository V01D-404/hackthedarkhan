'use client';

// Moderated Q&A (pre-moderation, reports) and personal-data requests.
import { Flag } from 'lucide-react';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { useLang } from '@/lib/i18n/lang';
import { Table } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Run = (type: string, payload?: Record<string, unknown>) => Promise<unknown>;

export function CommunityTab({ d, run }: { d: any; run: Run }) {
  const { t } = useLang();
  const qa: any[] = d.qa;
  const queue = qa.filter((q) => q.status === 'pending' || q.reports.length);
  return (
    <div className="space-y-5">
      <Panel title={t('Асуулт, хариулт — хянах', 'Q&A — moderation queue')} eyebrow={t('Зөвшөөрөхөөс өмнө юу ч нийтлэгдэхгүй', 'Nothing is public before approval')}>
        {queue.length ? <ul className="space-y-3">{queue.map((q) => (
          <li key={q.id} className="rounded-md border border-line bg-white p-3">
            <p className="font-semibold">{q.question}</p>
            {q.reports.length > 0 && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-danger"><Flag className="size-3.5" aria-hidden />{t('Мэдээлсэн', 'Reported')}: {q.reports.join(' · ')}</p>}
            <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run('moderateQuestion', { postId: q.id, status: String((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'approved'), answer: String(f.get('answer') ?? '') }); }}>
              <textarea name="answer" className="input" rows={2} maxLength={1500} defaultValue={q.answer} aria-label={t('Хариулт', 'Answer')} placeholder={t('Албан ёсны хариулт', 'Official answer')} />
              <div className="flex gap-2">
                <button className="btn btn-sm btn-primary" value="approved">{t('Хариулж нийтлэх', 'Answer & publish')}</button>
                <button className="btn btn-sm btn-ghost" value="hidden">{t('Нуух', 'Hide')}</button>
              </div>
            </form>
          </li>
        ))}</ul> : <p className="text-sm text-muted">{t('Хянах асуулт алга.', 'Nothing to moderate.')}</p>}
      </Panel>
      <Panel title={t('Нийтлэгдсэн', 'Published')}>
        <Table head={[t('Асуулт', 'Question'), t('Хариулт', 'Answer'), '']} empty={t('Нийтлэгдсэн асуулт алга.', 'No published questions.')}
          rows={qa.filter((q) => q.status === 'approved').map((q) => [q.question, q.answer, <button key="h" type="button" className="btn btn-sm btn-ghost" onClick={() => void run('moderateQuestion', { postId: q.id, status: 'hidden', answer: q.answer })}>{t('Нуух', 'Hide')}</button>])} />
      </Panel>
      <Panel title={t('Хувийн мэдээллийн хүсэлт', 'Personal-data requests')} eyebrow={t('Хандах, засах, татгалзах, устгах', 'Access, correction, withdrawal, deletion')}>
        <Table head={[t('Төрөл', 'Kind'), t('Дэлгэрэнгүй', 'Detail'), t('Огноо', 'When'), t('Төлөв', 'Status'), '']} empty={t('Хүсэлт алга.', 'No requests.')}
          rows={(d.dataRequests as any[]).map((r) => [r.kind, r.detail, r.at, <StatusTag key="s" tone={r.status === 'open' ? 'pending' : 'success'}>{r.status}</StatusTag>,
            r.status === 'open' ? (
              <form key="f" className="flex flex-wrap gap-1" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'done'; void run('resolveDataRequest', { requestId: r.id, status: v === 'refused' ? 'refused' : 'done', resolution: String(f.get('res')), executeDeletion: v === 'delete' }); }}>
                <input name="res" className="input min-h-9 py-1 text-xs" aria-label={t('Хариу', 'Resolution')} required minLength={5} maxLength={1000} />
                <button className="btn btn-sm btn-outline" value="done">{t('Шийдсэн', 'Done')}</button>
                {r.kind === 'deletion' && <button className="btn btn-sm btn-danger" value="delete">{t('Устгах (админ)', 'Delete (admin)')}</button>}
                <button className="btn btn-sm btn-ghost" value="refused">{t('Татгалзах', 'Refuse')}</button>
              </form>
            ) : r.resolution])} />
      </Panel>
    </div>
  );
}
