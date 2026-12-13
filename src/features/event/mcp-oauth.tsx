'use client';
// «AI холболт (MCP)»: endpoints to copy, connection instructions (Claude, ChatGPT, MCP Inspector, Claude Code)
// and the signed-in organizer's own OAuth connections with revoke. Styled by the .event portal CSS.
import { useEffect, useState } from 'react';

type Grant = {
  id: string;
  clientName: string;
  redirectHosts: string[];
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
  revokeReason: 'user' | 'client' | 'refresh_reuse' | 'code_reuse' | null;
};
type Data = { endpoints: { public: string; staff: string }; items: Grant[] };

const API = '/api/mcp/oauth/grants';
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

const active = (g: Grant) => !g.revokedAt && new Date(g.expiresAt) > new Date();
function state(g: Grant) {
  if (g.revokeReason === 'refresh_reuse' || g.revokeReason === 'code_reuse') return 'Аюулгүй байдлын үүднээс цуцалсан · Revoked (token reuse)';
  if (g.revokedAt) return 'Цуцалсан · Revoked';
  if (!active(g)) return 'Хугацаа дууссан · Expired';
  return 'Идэвхтэй · Active';
}

function Secondary({ children }: { children: string }) {
  return <span className="block text-sm font-normal opacity-70">{children}</span>;
}

function CopyField({ id, label, en, value }: { id: string; label: string; en: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label htmlFor={id}>
        {label}
        <Secondary>{en}</Secondary>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input id={id} readOnly value={value} className="min-w-0 flex-1 font-mono" onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          className="secondary"
          aria-label={label + ' хуулах'}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? 'Хууллаа' : 'Хуулах'}
        </button>
      </div>
    </div>
  );
}

export function McpConnect() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setError('');
    try {
      setData(await call<Data>('GET'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.');
    }
  }

  useEffect(() => {
    let live = true;
    call<Data>('GET').then(
      (r) => live && setData(r),
      (e) => live && setError(e instanceof Error ? e.message : 'Ачаалж чадсангүй.'),
    );
    return () => {
      live = false;
    };
  }, []);

  async function revoke(id: string) {
    setBusy(true);
    setMessage('');
    try {
      await call('DELETE', { id });
      setMessage('Холболтыг цуцаллаа.');
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Цуцалж чадсангүй.');
    } finally {
      setBusy(false);
    }
  }

  const staff = data?.endpoints.staff ?? '';
  return (
    <section aria-labelledby="mcp-connect-title">
      <h2 id="mcp-connect-title">
        AI програм холбох
        <Secondary>Connect an AI client</Secondary>
      </h2>
      <p>
        Нийтийн хаяг нь нэвтрэлтгүй, зөвхөн нийтийн 5 хэрэгсэлтэй. Ажилтны хаяг OAuth-аар (нэвтэрч, TOTP шалгуулж, зөвшөөрөл
        өгнө) бүх 7 хэрэгслийг нээнэ; эрх тань хасагдвал шууд зогсоно.
        <Secondary>
          The public endpoint needs no sign-in and serves the 5 public tools. The staff endpoint uses OAuth (sign in, TOTP,
          approve) and serves all 7 read-only tools; access stops as soon as your role is removed.
        </Secondary>
      </p>

      {error ? (
        <div className="notice">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Дахин ачаалах
          </button>
        </div>
      ) : !data ? (
        <p>Ачаалж байна… · Loading…</p>
      ) : (
        <>
          <div className="grid gap-3">
            <CopyField id="mcp-endpoint-public" label="Нийтийн хаяг" en="Public endpoint (no auth)" value={data.endpoints.public} />
            <CopyField id="mcp-endpoint-staff" label="Ажилтны хаяг (OAuth)" en="Staff endpoint (OAuth or staff token)" value={staff} />
          </div>

          <details>
            <summary>Claude (custom connector)</summary>
            <ol className="list-decimal pl-5 text-sm">
              <li>Settings → Connectors → Add custom connector.</li>
              <li>URL: ажилтны хаяг · paste the staff endpoint. OAuth Client ID/Secret хоосон үлдээнэ (автоматаар бүртгэнэ).</li>
              <li>Connect → энэ сайтад нэвтэрч, TOTP оруулаад «Зөвшөөрөх» дарна.</li>
            </ol>
            <p className="text-sm">Claude.ai-ийн cloud connector нь нийтэд нээлттэй HTTPS хаяг шаарддаг. · Cloud connectors need a public HTTPS deployment.</p>
          </details>
          <details>
            <summary>ChatGPT (developer mode connector)</summary>
            <ol className="list-decimal pl-5 text-sm">
              <li>Settings → Apps &amp; Connectors → Advanced → Developer mode асаана.</li>
              <li>Create connector → MCP server URL: ажилтны хаяг · Authentication: OAuth.</li>
              <li>Нэвтэрч, TOTP оруулаад «Зөвшөөрөх» дарна. Бүх хэрэгсэл зөвхөн уншина.</li>
            </ol>
            <p className="text-sm">Нийтэд нээлттэй HTTPS хаяг шаардлагатай. · Requires a public HTTPS deployment.</p>
          </details>
          <details>
            <summary>MCP Inspector</summary>
            <pre className="overflow-x-auto text-sm">
              <code>npx @modelcontextprotocol/inspector</code>
            </pre>
            <p className="text-sm">
              Transport: Streamable HTTP · URL: ажилтны хаяг · Open Auth Settings → Quick OAuth Flow (эсвэл Connect). Нийтийн хаягт
              нэвтрэлт хэрэггүй.
            </p>
          </details>
          <details>
            <summary>Claude Code</summary>
            <pre className="overflow-x-auto text-sm">
              <code>claude mcp add --transport http htd-staff {staff}</code>
            </pre>
            <p className="text-sm">Дараа нь Claude Code дотор /mcp → htd-staff → Authenticate.</p>
          </details>

          <h3>
            OAuth холболтууд
            <Secondary>Your OAuth connections</Secondary>
          </h3>
          <div role="status" className="font-semibold empty:hidden">
            {busy ? 'Түр хүлээнэ үү…' : message}
          </div>
          {data.items.length === 0 ? (
            <p>Холболт алга. · No connections yet.</p>
          ) : (
            <ul className="grid gap-2">
              {data.items.map((g) => (
                <li key={g.id}>
                  <article>
                    <h4>{g.clientName}</h4>
                    <p className="text-sm">
                      {state(g)} · {g.redirectHosts.join(', ')} · Үүсгэсэн {date(g.createdAt)} · Сүүлд ашигласан {date(g.lastUsedAt)} ·
                      Дуусах {date(g.expiresAt)}
                    </p>
                    {active(g) && (
                      <button type="button" className="secondary" disabled={busy} onClick={() => void revoke(g.id)}>
                        Холболт цуцлах · Revoke connection
                      </button>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export default McpConnect;
