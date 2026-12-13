'use client';
// MCP OAuth consent screen. Presentation only: the server validated the request and the user's authority and
// issued a single-use request token. The decision is posted as JSON (same origin + session) and the browser then
// navigates to the returned redirect (a form POST redirect would be blocked by the site's CSP form-action).
import { useState } from 'react';
import { Button, StatusTag } from '@/components/ui/primitives';
import type { L } from '@/lib/i18n/core';

type Client = { name: string; redirectHost: string; loopback: boolean; scope: string; resource: string; email: string };
export type ConsentScreen =
  | { status: 'invalid'; message: L }
  | { status: 'ready'; requestToken: string; expiresAt: string; client: Client }
  | { status: 'verify' | 'mfa' | 'forbidden'; denyUrl: string; client: Client };

function Secondary({ children }: { children: string }) {
  return <span className="mt-0.5 block text-sm font-normal text-muted">{children}</span>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="mx-auto grid min-h-dvh w-full max-w-xl content-center px-4 py-10 outline-none">
      <section aria-labelledby="consent-title" className="rounded-lg border border-line bg-paper">
        <header className="border-b border-line px-5 py-4">
          <p className="eyebrow mb-1 text-muted">HACK THE DARKHAN 2027 · MCP</p>
          <h1 id="consent-title" className="text-xl leading-7 font-bold">
            AI холболт зөвшөөрөх
            <Secondary>Authorize an AI connection</Secondary>
          </h1>
        </header>
        <div className="grid gap-4 p-5">{children}</div>
      </section>
    </main>
  );
}

function Details({ client }: { client: Client }) {
  return (
    <dl className="grid gap-3 text-sm">
      <div>
        <dt className="font-semibold">Програм · Client</dt>
        <dd className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="break-all">{client.name}</span>
          <StatusTag tone="pending">Өөрөө мэдүүлсэн нэр · self-declared</StatusTag>
        </dd>
      </div>
      <div>
        <dt className="font-semibold">Код илгээх хаяг · Redirect host</dt>
        <dd className="mt-0.5 font-mono break-all">{client.redirectHost}</dd>
        {client.loopback && (
          <dd className="mt-0.5 text-muted">
            Энэ компьютер дээр ажиллаж буй програм (localhost). · An app running on this computer.
          </dd>
        )}
        <dd className="mt-0.5 text-muted">
          Жишээ: Claude — claude.ai, ChatGPT — chatgpt.com, Claude Code / Inspector — localhost. Танихгүй хаяг бол татгалзана уу.
          · If you do not recognise this host, deny.
        </dd>
      </div>
      <div>
        <dt className="font-semibold">Эрх · Scope</dt>
        <dd className="mt-0.5">
          <span className="font-mono">{client.scope}</span> — зөвхөн унших: үйл ажиллагааны болон багийн хамрах хүрээний
          нэгтгэсэн тоо. Хүүхдийн нэр, холбоо барих мэдээлэл, асран хамгаалагчийн өгөгдөл, төслийн агуулга, шүүгчийн
          оноо дамжихгүй. Өгөгдөл өөрчлөх эрхгүй.
          <Secondary>Read-only aggregate operations and team-coverage counts. No child names, contacts, guardian data, project content or per-judge scores. No write access.</Secondary>
        </dd>
      </div>
      <div>
        <dt className="font-semibold">Хандах цэг · Resource</dt>
        <dd className="mt-0.5 font-mono break-all">{client.resource}</dd>
      </div>
      <div>
        <dt className="font-semibold">Хэрэглэгч · Signed in as</dt>
        <dd className="mt-0.5 break-all">{client.email}</dd>
      </div>
    </dl>
  );
}

export function McpOAuthConsent({ view }: { view: ConsentScreen }) {
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null);
  const [error, setError] = useState('');

  if (view.status === 'invalid') {
    return (
      <Shell>
        <div role="alert" className="grid gap-2">
          <p className="font-semibold">{view.message.mn}</p>
          <p className="text-sm text-muted">{view.message.en}</p>
        </div>
      </Shell>
    );
  }

  if (view.status !== 'ready') {
    const reason =
      view.status === 'verify'
        ? ['Имэйл хаягаа баталгаажуулсны дараа холбох боломжтой.', 'Verify your email address first.']
        : view.status === 'mfa'
          ? ['Энэ нэвтрэлтэд баталгаажуулах код (TOTP) шалгагдаагүй байна. Гараад, кодоо оруулж дахин нэвтэрнэ үү.', 'This session has not passed the TOTP check. Sign out and sign in again with your code.']
          : ['Зөвхөн энэ эвентийн зохион байгуулагч эсвэл админ AI холболт зөвшөөрөх боломжтой.', 'Only organizers or admins of this event can authorize an AI connection.'];
    return (
      <Shell>
        <Details client={view.client} />
        <div role="alert" className="rounded-md border border-warning/40 bg-warning-soft p-3 text-sm">
          <p className="font-semibold">{reason[0]}</p>
          <p className="text-muted">{reason[1]}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view.status === 'mfa' && (
            <a className="btn btn-outline" href="/account">
              Бүртгэл · Account
            </a>
          )}
          <a className="btn btn-outline" href={view.denyUrl} rel="noreferrer">
            Програм руу буцах · Return to the app
          </a>
        </div>
      </Shell>
    );
  }

  async function decide(decision: 'allow' | 'deny') {
    if (view.status !== 'ready') return;
    setBusy(decision);
    setError('');
    try {
      const res = await fetch('/api/mcp/oauth/authorize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: view.requestToken, decision }),
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.redirect !== 'string') throw new Error(data?.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
      window.location.assign(data.redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Үйлдэл амжилтгүй.');
      setBusy(null);
    }
  }

  return (
    <Shell>
      <p>
        <strong>{view.client.name}</strong> нь таны нэрийн өмнөөс HTD-ийн ажилтны нэгтгэсэн мэдээллийг унших эрх хүсэж байна.
        <Secondary>This client asks to read HTD staff aggregates on your behalf.</Secondary>
      </p>
      <Details client={view.client} />
      <p className="text-sm text-muted">
        Хандалтын түлхүүр 1 цаг, холболт 30 хоног хүчинтэй. Эрх тань хасагдах эсвэл TOTP-оо дахин тохируулбал холболт шууд
        зогсоно. «AI холболт (MCP)» хэсгээс хэзээ ч цуцална.
        <Secondary>Access tokens last 1 hour, the connection 30 days. Losing your role or resetting TOTP stops it at once. Revoke any time in the «AI холболт (MCP)» tab.</Secondary>
      </p>
      <div role="status" aria-live="polite" className="text-sm font-semibold empty:hidden">
        {busy ? 'Түр хүлээнэ үү… · Please wait…' : error}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={!!busy} onClick={() => void decide('allow')}>
          Зөвшөөрөх · Allow
        </Button>
        <Button variant="outline" disabled={!!busy} onClick={() => void decide('deny')}>
          Татгалзах · Deny
        </Button>
      </div>
    </Shell>
  );
}

export default McpOAuthConsent;
