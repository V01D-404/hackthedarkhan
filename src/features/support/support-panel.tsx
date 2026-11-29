'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/layout/platform-shell';
import { Panel } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { A } from '@/lib/demo/actions';
import { useDemo } from '@/lib/demo/store';

const labels = { help: 'Тусламж', mentor: 'Ментор', equipment: 'Тоног төхөөрөмж' };

export function SupportPage({ desk = false }: { desk?: boolean }) {
  return <>
    <PageHeader title={desk ? 'Тусламжийн хүсэлтүүд' : 'Тусламж хүсэх'} eyebrow={desk ? 'Үйл ажиллагаа' : 'Бүтээгч'} />
    <StoreGate><RequestList desk={desk} /></StoreGate>
  </>;
}

function RequestList({ desk }: { desk: boolean }) {
  const { extra } = useDemo();
  const { act } = useToast();
  const rows = desk ? extra?.supportDesk : extra?.support;
  const enrolled = extra?.me?.applicationStatus === 'accepted';
  return <div className="max-w-3xl space-y-5">
    {!desk && (enrolled ? <Panel title="Шинэ хүсэлт">
      <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        if ((await act(A.requestSupport(String(values.get('kind')), String(values.get('message'))))).ok) form.reset();
      }}>
        <label className="block font-semibold">Хүсэлтийн төрөл<select name="kind" className="input mt-1">{Object.entries(labels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
        <label className="block font-semibold">Юу хэрэгтэй байна вэ?<textarea className="input mt-1" name="message" minLength={8} maxLength={400} required rows={3} /></label>
        <p className="text-sm text-muted">Хүсэлтийг үйлчилгээний баг харна. Хувийн холбоо барих мэдээлэл оруулах хэрэггүй.</p>
        <button className="btn btn-primary">Хүсэлт илгээх</button>
      </form>
    </Panel> : <Link className="link-underline" href="/faq">Түгээмэл асуулт, хариулт үзэх</Link>)}
    <Panel title={desk ? 'Ирсэн хүсэлтүүд' : 'Миний хүсэлтүүд'}>
      {rows?.length ? <ul className="divide-y divide-line">
        {rows.map((item) => <li key={item.id} className="space-y-2 py-3">
          <p className="font-bold">{labels[item.kind]} · {item.loanStatus === 'returned' ? 'Буцаан авсан' : item.loanStatus === 'lent' ? 'Төхөөрөмж олгосон' : item.resolved ? 'Хариулсан' : 'Хариу хүлээж байна'}</p>
          <p className="whitespace-pre-wrap break-words">{item.message}</p>
          {item.answer && <p className="rounded-md bg-cream p-3">{item.answer}</p>}
          {desk && !item.resolved && <form className="flex flex-wrap gap-2" onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void act(A.resolveSupport(item.id, String(form.get('answer'))));
          }}>
            <input className="input flex-1" name="answer" aria-label="Хариу" minLength={3} maxLength={400} required />
            <button className="btn btn-primary">Хариу илгээх</button>
          </form>}
        </li>)}
      </ul> : <p className="text-muted">Одоогоор хүсэлт алга.</p>}
    </Panel>
  </div>;
}

export function NotificationList() {
  const { extra } = useDemo();
  const { act } = useToast();
  if (!extra?.notifications?.length) return null;
  return <Panel title="Хувийн мэдэгдэл">
    <ul className="divide-y divide-line">
      {extra.notifications.map((notice) => <li key={notice.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <p>{notice.message}</p>
        {!notice.read && <button type="button" className="btn btn-outline btn-sm" onClick={() => void act(A.markNoticeRead(notice.id))}>Уншсан</button>}
      </li>)}
    </ul>
  </Panel>;
}
