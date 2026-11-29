'use client';

import { useState } from 'react';
import { Panel } from '@/components/ui/primitives';
import { Field, Table } from '@/features/ops/kit';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';

type Run = (type: string, payload: Record<string, unknown>) => Promise<unknown>;
type History = { id: string; actorId: string | null; messageMn: string; messageEn: string; createdAt: string };
const staffRoles = ['crew', 'judge', 'organizer', 'admin'] as const;
const labels = {
  owner: 'Эзэмшигч', admin: 'Администратор', organizer: 'Зохион байгуулагч',
  crew: 'Ажилтан', judge: 'Шүүгч', builder: 'Оролцогч', applicant: 'Энгийн хэрэглэгч',
};
const statuses: Record<string, string> = { accepted: 'Бүртгэгдсэн', review: 'Баталгаажуулж байна', waitlist: 'Хүлээлгийн жагсаалт', withdrawn: 'Цуцалсан', rejected: 'Хаагдсан' };

export function AccountsTab({ run }: { run: Run }) {
  const { user, extra } = useDemo();
  const { lang } = useLang();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [verification, setVerification] = useState('');
  const [status, setStatus] = useState('');
  const [history, setHistory] = useState<{ name: string; entries?: History[]; error?: boolean }>();
  const [busy, setBusy] = useState(false);
  const admin = !!user?.roles.includes('admin');
  const owner = !!user?.isOwner || !!(user?.isFixture && admin);
  const q = query.trim().toLowerCase();
  const accounts = extra?.users ?? [];
  const filtered = accounts.filter((account) =>
    (!q || account.displayName.toLowerCase().includes(q) || account.email.includes(q)) &&
    (!role || (role === 'owner' ? account.owner : account.roles.some((r) => r === role))) &&
    (!verification || account.verified === (verification === 'yes')) &&
    (!status || account.disabled === (status === 'suspended')),
  );

  async function openHistory(id: string, name: string) {
    setHistory({ name });
    setBusy(true);
    try {
      const res = await fetch('/api/ops/accounts/' + encodeURIComponent(id), { cache: 'no-store' });
      if (!res.ok) throw new Error('history');
      const { history: entries } = await res.json() as { history: History[] };
      setHistory({ name, entries });
    } catch {
      setHistory({ name, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function change(type: string, payload: Record<string, unknown>) {
    setBusy(true);
    try { await run(type, payload); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <Panel title="Хэрэглэгчид ба эрхийн удирдлага">
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Нэр эсвэл имэйл"><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
          <Field label="Эрх"><select className="input" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Бүгд</option>{Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
          <Field label="Имэйл"><select className="input" value={verification} onChange={(e) => setVerification(e.target.value)}><option value="">Бүгд</option><option value="yes">Баталгаажсан</option><option value="no">Баталгаажаагүй</option></select></Field>
          <Field label="Төлөв"><select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Бүгд</option><option value="active">Идэвхтэй</option><option value="suspended">Түр хаасан</option></select></Field>
        </div>
        <Table head={['Хэрэглэгч', 'Төлөв', 'Эвентийн бүртгэл', 'Эрх', 'Үйлдэл']} empty="Тохирох бүртгэл алга." rows={filtered.map((account) => {
          const manageable = account.id !== user?.id && !account.owner && (owner || !account.roles.includes('admin')) && (admin || !account.roles.includes('organizer'));
          return [
            <div key="account"><strong>{account.displayName}</strong><div className="break-all text-xs text-muted">{account.email}</div></div>,
            <span key="status">{account.disabled ? 'Түр хаасан' : 'Идэвхтэй'} · {account.verified ? 'Имэйл баталгаажсан' : 'Имэйл баталгаажаагүй'}</span>,
            account.registration ? (statuses[account.registration] ?? account.registration) : 'Бүртгүүлээгүй',
            <div key="roles" className="flex flex-wrap gap-1">
              {account.owner && <strong>Эзэмшигч</strong>}
              {staffRoles.map((r) => {
                const granted = account.roles.includes(r);
                const allowed = manageable && (r === 'admin' ? owner : admin) && (granted || (account.verified && !account.disabled));
                return <button key={r} type="button" aria-pressed={granted} disabled={!allowed || busy} className={`btn btn-sm ${granted ? 'btn-dark' : 'btn-outline'}`} onClick={() => void change('setRole', { userId: account.id, role: r, grant: !granted })}>{labels[r]}</button>;
              })}
            </div>,
            <div key="actions" className="flex flex-wrap gap-1">
              {admin && manageable && <button type="button" className="btn btn-sm btn-outline" disabled={busy} onClick={() => void change('setAccountStatus', { userId: account.id, suspended: !account.disabled })}>{account.disabled ? 'Сэргээх' : 'Түр хаах'}</button>}
              {admin && <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => void openHistory(account.id, account.displayName)}>Аудит</button>}
            </div>,
          ];
        })} />
      </Panel>
      {history && <Panel title={history.name + ' · Аудит'}>
        {history.error ? <p role="alert">Түүхийг ачаалж чадсангүй.</p> : history.entries ?
          <Table head={['Огноо', 'Үйлдэл', 'Хийсэн хэрэглэгч']} empty="Аудитын бичлэг алга." rows={history.entries.map((entry) => [
            new Date(entry.createdAt).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' }),
            lang === 'mn' ? entry.messageMn : entry.messageEn,
            accounts.find((account) => account.id === entry.actorId)?.displayName ?? 'Систем',
          ])} /> : <p role="status">Ачаалж байна…</p>}
      </Panel>}
    </div>
  );
}
