'use client';

// Moderated community Q&A: anyone signed in asks; nothing is public until an organizer answers and approves.
// No private messaging between participants.
import { Flag, MessagesSquare } from 'lucide-react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useLang } from '@/lib/i18n/lang';
import { useOps, useRun } from '@/features/ops/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function CommunityPage() {
  const { t } = useLang();
  return (
    <>
      <PageHeader eyebrow={t('Бүтээгч', 'Builder')} title={t('Асуулт, хариулт', 'Community Q&A')} />
      <StoreGate><Body /></StoreGate>
    </>
  );
}

function Body() {
  const { t } = useLang();
  const pub = useOps<any>('public');
  const me = useOps<any>('me');
  const run = useRun(async () => { await pub.reload(); await me.reload(); });
  return (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-[1fr_340px]">
      <Panel title={t('Хариулсан асуултууд', 'Answered questions')} eyebrow={t('Зохион байгуулагч хянасан', 'Moderated by organizers')}>
        {pub.data?.qa?.length ? <ul className="divide-y divide-line">{pub.data.qa.map((q: any) => (
          <li key={q.id} className="py-3">
            <p className="font-semibold">{q.question}</p>
            <p className="mt-1 rounded-md bg-cream p-3 text-sm">{q.answer}</p>
            <details className="mt-1 text-xs text-muted"><summary className="inline-flex cursor-pointer items-center gap-1"><Flag className="size-3" aria-hidden />{t('Зохисгүй гэж мэдээлэх', 'Report')}</summary>
              <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); void run('reportPost', { postId: q.id, reason: String(new FormData(e.currentTarget).get('r')) }); e.currentTarget.reset(); }}>
                <input name="r" className="input min-h-8 py-0.5 text-xs" aria-label={t('Шалтгаан', 'Reason')} minLength={5} maxLength={300} required /><button className="btn btn-sm btn-outline">{t('Илгээх', 'Send')}</button>
              </form>
            </details>
          </li>
        ))}</ul> : <p className="text-sm text-muted">{t('Одоогоор нийтэлсэн асуулт алга.', 'No published questions yet.')}</p>}
      </Panel>
      <div className="space-y-5">
        <Panel title={t('Асуулт асуух', 'Ask a question')}>
          <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const out = await run('askQuestion', { question: String(new FormData(f).get('q')) }); if (out.ok) f.reset(); }}>
            <label htmlFor="qa-q" className="sr-only">{t('Асуулт', 'Question')}</label>
            <textarea id="qa-q" name="q" className="input" rows={3} minLength={8} maxLength={500} required />
            <p className="text-xs text-muted">{t('Нийтэд харагдах тул нэр, утас, хувийн мэдээлэл бүү бичээрэй. Хувийн асуудлаа «Тусламж» хэсгээр илгээнэ.', 'Questions may be published, so leave out names, phone numbers and personal details. Use Help for private matters.')}</p>
            <button className="btn btn-primary"><MessagesSquare className="size-4" aria-hidden /> {t('Илгээх', 'Send')}</button>
          </form>
        </Panel>
        {me.data?.questions?.length > 0 && (
          <Panel title={t('Миний асуултууд', 'My questions')}>
            <ul className="space-y-2 text-sm">{me.data.questions.map((q: any) => <li key={q.id}><StatusTag tone={q.status === 'approved' ? 'success' : q.status === 'hidden' ? 'neutral' : 'pending'}>{q.status === 'approved' ? t('Нийтлэгдсэн', 'Published') : q.status === 'hidden' ? t('Нийтлээгүй', 'Not published') : t('Хянагдаж буй', 'In review')}</StatusTag> {q.question}</li>)}</ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
