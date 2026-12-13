'use client';
// Organizer MCP access tokens: list own tokens, create one (shown once), revoke. Styled by the .event portal CSS.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { McpConnect } from './mcp-oauth';

type Token = {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};
type Created = Token & { token: string };

const API = '/api/v2/mcp-tokens';
const date = (v: string | null) =>
  v ? new Date(v).toLocaleString('mn-MN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ulaanbaatar' }) : '—';

async function call<T>(method: string, body?: unknown): Promise<T> {
  const res = await fetch(API, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
  return data as T;
}

function state(t: Token) {
  if (t.revokedAt) return 'Цуцалсан · Revoked';
  if (new Date(t.expiresAt) <= new Date()) return 'Хугацаа дууссан · Expired';
  return 'Идэвхтэй · Active';
}

function Secondary({ children }: { children: string }) {
  return <span className="block text-sm font-normal opacity-70">{children}</span>;
}

export function McpTokens() {
  const [items, setItems] = useState<Token[] | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);

  // Event handlers reload; the initial load sets state only from the promise callbacks.
  const load = useCallback(async () => {
    setError('');
    try {
      setItems((await call<{ items: Token[] }>('GET')).items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.');
    }
  }, []);

  useEffect(() => {
    let live = true;
    call<{ items: Token[] }>('GET').then(
      (r) => live && setItems(r.items),
      (e) => live && setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.'),
    );
    return () => {
      live = false;
    };
  }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const label = String(form.get('label') ?? '').trim();
    const days = Number(form.get('days') ?? 7);
    setBusy(true);
    setMessage('');
    setCopied(false);
    try {
      const { item } = await call<{ item: Created }>('POST', { label, days });
      setCreated(item);
      (e.target as HTMLFormElement).reset();
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Үүсгэж чадсангүй.');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setMessage('');
    try {
      await call('DELETE', { id });
      if (created?.id === id) setCreated(null);
      setMessage('Түлхүүрийг цуцаллаа.');
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Цуцалж чадсангүй.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.token);
      setCopied(true);
    } catch {
      setMessage('Хуулж чадсангүй. Гараар сонгож хуулна уу.');
    }
  }

  return (
    <>
    <McpConnect />
    <section aria-labelledby="mcp-tokens-title">
      <h2 id="mcp-tokens-title">
        MCP хандалтын түлхүүр
        <Secondary>Personal MCP access tokens (Bearer header for Claude Code, Inspector or /api/mcp)</Secondary>
      </h2>
      <p>
        Зөвхөн нэгтгэсэн тоо (ирц, баг, шүүлтийн хамрах хүрээ) уншина. Хувийн мэдээлэл, оноо, нууц өгөгдөл дамжуулахгүй.
        Түлхүүр бүр 1–30 хоногийн хугацаатай, нэг хэрэглэгчид идэвхтэй 5 хүртэл.
        <Secondary>Read-only aggregate counts for MCP clients. Tokens expire in 1–30 days; at most 5 active.</Secondary>
      </p>

      <div role="status" className="font-semibold empty:hidden">
        {busy ? 'Түр хүлээнэ үү…' : message}
      </div>

      {created && (
        <div className="notice">
          <p>
            <strong>Шинэ түлхүүр зөвхөн одоо харагдана. Хуулж аюулгүй газар хадгална уу.</strong>
            <Secondary>This token is shown only once. Copy it now and store it securely.</Secondary>
          </p>
          <label>
            {created.label}
            <input readOnly value={created.token} onFocus={(e) => e.currentTarget.select()} aria-label="MCP token" />
          </label>
          <p className="text-sm">
            Хэнд ч бүү дамжуул, чат, репозитор, баримт бичигт бүү оруул. Алдагдсан бол шууд цуцал.
            <Secondary>Never share it or paste it into chats, repositories or documents. Revoke it immediately if leaked.</Secondary>
          </p>
          <button type="button" className="primary" onClick={() => void copy()}>
            {copied ? 'Хууллаа' : 'Хуулах'}
          </button>
          <button type="button" className="secondary" onClick={() => setCreated(null)}>
            Нуух
          </button>
        </div>
      )}

      <form onSubmit={(e) => void create(e)}>
        <fieldset disabled={busy} className="min-w-0">
          <label>
            Нэр (жишээ: Claude Code — зөөврийн компьютер)
            <Secondary>Label</Secondary>
            <input name="label" required minLength={1} maxLength={60} />
          </label>
          <label>
            Хугацаа (хоног)
            <Secondary>Valid for (days)</Secondary>
            <select name="days" defaultValue="7">
              {[1, 3, 7, 14, 30].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Түлхүүр үүсгэх</button>
        </fieldset>
      </form>

      {error ? (
        <div className="notice">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Дахин ачаалах
          </button>
        </div>
      ) : items === null ? (
        <p>Ачаалж байна… · Loading…</p>
      ) : items.length === 0 ? (
        <p>Түлхүүр алга. · No tokens yet.</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((t) => (
            <li key={t.id}>
              <article>
                <h3>{t.label}</h3>
                <p className="text-sm">
                  {state(t)} · Үүсгэсэн {date(t.createdAt)} · Дуусах {date(t.expiresAt)} · Сүүлд ашигласан {date(t.lastUsedAt)}
                </p>
                {!t.revokedAt && new Date(t.expiresAt) > new Date() && (
                  <button type="button" className="secondary" disabled={busy} onClick={() => void revoke(t.id)}>
                    Цуцлах · Revoke
                  </button>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
    </>
  );
}

export default McpTokens;
