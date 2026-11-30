'use client';

import { Panel } from '@/components/ui/primitives';
import { Field, Table } from '@/features/ops/kit';

type Evidence = { id: string; name: string; mime: string; status: 'pending' | 'cleared' | 'rejected'; project: string };
type Run = (type: string, payload: Record<string, unknown>) => Promise<unknown>;
const statusLabel = { pending: 'Хорионд', cleared: 'Татахыг зөвшөөрсөн', rejected: 'Хориглосон' };

export function EvidenceReview({ files, schedulePublished, run }: { files: Evidence[]; schedulePublished: boolean; run: Run }) {
  return (
    <div className="mt-5 space-y-5">
      <Panel title="Нийтийн хуваарь">
        <p className="mb-3 text-sm text-muted">Мөр нэмэх, засах эсвэл устгахад хуваарь нууж, дахин батлуулна.</p>
        <button type="button" className="btn btn-outline" onClick={() => void run('setSchedulePublished', { published: !schedulePublished })}>
          {schedulePublished ? 'Хуваарийг нуух' : 'Хуваарь нийтлэх'}
        </button>
      </Panel>
      <Panel title="Нотлох файлын аюулгүй байдал">
        <p className="mb-3 text-sm text-muted">Хорионд байгаа файлыг платформоос татах боломжгүй. Тусгаарласан орчинд хийсэн шалгалтын бүртгэлийн дугаарыг оруулсны дараа зөвшөөрнө.</p>
        <Table head={['Төсөл, файл', 'Төлөв', 'Шалгалт']} empty="Нотлох файл алга." rows={files.map((file) => [
          <div key="name"><strong>{file.project}</strong><p>{file.name} · {file.mime}</p></div>,
          statusLabel[file.status],
          file.status === 'rejected' ? null : <form key="review" className="grid gap-2" onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            await run('reviewEvidenceSafety', { assetId: file.id, status: data.get('status'), reference: data.get('reference') });
          }}>
            <Field label="Шалгалтын дугаар"><input className="input" name="reference" required minLength={8} maxLength={240} /></Field>
            <Field label="Шийдвэр"><select className="input" name="status" defaultValue="rejected"><option value="rejected">Хориглох</option>{file.status === 'pending' && <option value="cleared">Шалгасан, зөвшөөрөх</option>}</select></Field>
            <button className="btn btn-sm btn-outline" type="submit">Хадгалах</button>
          </form>,
        ])} />
      </Panel>
    </div>
  );
}
