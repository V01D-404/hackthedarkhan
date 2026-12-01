'use client';

import { CameraScanner } from './camera-scanner';
import { LIVE } from '@/lib/app-mode';
import { CircleAlert, CircleCheck, CircleX, LogOut, ScanLine, Search, Shirt } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { Button, cx, DemoTag, EmptyState, Metric, Panel, StatusTag } from '@/components/ui/primitives';
import { StoreGate } from '@/components/ui/store-gate';
import { useToast } from '@/components/ui/toast';
import { byId, currentApplicant, opsCounts } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import { A } from '@/lib/demo/actions';
import { normalizeToken } from '@/lib/demo/transitions';

import type { Applicant, Outcome } from '@/lib/demo/types';
import { checkInLabel, QrCode } from '@/features/ticket/ticket-card';
import type { Text } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/lang';

type Result = { kind: 'ok' | 'duplicate' | 'invalid'; message: Text; applicantId: string | null; token: string; seq: number };

export function CheckInDesk() {
  const { t } = useLang();
  return (
    <>
      <PageHeader
        eyebrow="Үйл ажиллагаа"
        status={LIVE ? undefined : <DemoTag />}
        title="Тасалбараар нэвтрүүлэх"
        lede={LIVE ? t('Тасалбарын код нь санамсаргүй, нэргүй. Давхар оролтыг сервер хаана.', 'Ticket codes are random and anonymous. The server blocks duplicate entry.') : t(
          'Токен нь нэргүй, зохиомол. Камер заавал биш — гараар оруулах нь үргэлж ажиллана. Энд хийсэн өөрчлөлт builder болон зохион байгуулагчийн самбарт шууд тусна.',
          'Tokens are anonymous and fictional. A camera is optional — manual entry always works. Changes here show up instantly on the builder and organizer dashboards.',
        )}
      />
      <StoreGate>
        <Desk />
      </StoreGate>
    </>
  );
}

function Desk() {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const me = currentApplicant(state);
  const [token, setToken] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [query, setQuery] = useState('');
  const [sample, setSample] = useState<string>(me?.ticketToken ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const c = opsCounts(state);

  const samples = useMemo(() => {
    const list = state.applicants.filter((a) => a.status === 'accepted').slice(0, 8);
    return me ? [me, ...list.filter((a) => a.id !== me.id)] : list;
  }, [state.applicants, me]);
  const scanTarget = byId(state.applicants, samples.find((a) => a.ticketToken === sample)?.id ?? samples[0]?.id) ?? null;

  const submitToken = async (raw: string) => {
    const tok = normalizeToken(raw);
    const o: Outcome = await act(A.checkIn(tok));
    const a = o.state.applicants.find((x) => x.ticketToken === tok) ?? null;
    // Every check-in attempt writes one log entry; its kind tells us which result to show.
    const metaKind = o.meta?.kind as Result['kind'] | undefined;
    const kind = metaKind ?? (o.ok ? 'ok' : o.state.log[0]?.kind === 'duplicate' ? 'duplicate' : 'invalid');
    setResult({ kind, message: o.message, applicantId: a?.id ?? null, token: tok, seq: Date.now() });
    setToken('');
    inputRef.current?.focus();
  };

  const rows = state.applicants.filter((a) => a.status === 'accepted' && (!query || a.displayName.toLowerCase().includes(query.toLowerCase()) || a.ticketToken.includes(query.toUpperCase())));
  const recent = state.log.filter((x) => ['checkin', 'duplicate', 'invalid', 'checkout', 'merch'].includes(x.kind)).slice(0, 7);
  const resultApplicant = result?.applicantId ? byId(state.applicants, result.applicantId) : null;

  return (
    <div className="space-y-6">
      {/* Counters derive from the same store as /organizer */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
        {[
          { l: t('Check-in', 'Checked in'), v: c.checkedIn, s: t(`${c.accepted} хүлээн авснаас`, `of ${c.accepted} accepted`) },
          { l: t('Танхимд', 'On site'), v: c.onSite, s: t(`${c.checkedOut} гарсан`, `${c.checkedOut} left`) },
          { l: t('Merch олгосон', 'Merch given'), v: c.merch, s: t('Футболк + бэйж', 'T-shirt + badge') },
          { l: t('Хүлээгдэж буй', 'Waiting'), v: c.accepted - c.checkedIn, s: t('Ирээгүй', 'Not arrived') },
        ].map((m) => (
          <div key={m.l} className="bg-paper p-4">
            <Metric label={m.l} value={m.v} sub={m.s} />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <Panel id="scan" title={t('Тасалбар шалгах', 'Check a ticket')} eyebrow={t('Скан эсвэл гараар', 'Scan or type')}>
            <div className={cx('grid gap-6', !LIVE && 'md:grid-cols-[auto_1fr]')}>
              {!LIVE && (
                <>
              {/* Scan simulation: the QR here is the real code from the selected ticket */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative rounded-md bg-charcoal p-3">
                  {scanTarget && <QrCode value={scanTarget.ticketToken} size={150} />}
                  <span aria-hidden className="absolute inset-3 border-2 border-orange/80" />
                </div>
                <label htmlFor="sample" className="sr-only">
                  {t('Скан хийх жишээ тасалбар', 'Example ticket to scan')}
                </label>
                <select id="sample" className="input w-full text-sm" value={scanTarget?.ticketToken ?? ''} onChange={(e) => setSample(e.target.value)}>
                  {samples.map((a) => (
                    <option key={a.id} value={a.ticketToken}>
                      {a.displayName}
                      {a.id === me?.id ? t(' (таны)', ' (yours)') : ''} · {a.ticketToken}
                    </option>
                  ))}
                </select>
                <Button variant="dark" className="w-full" onClick={() => scanTarget && submitToken(scanTarget.ticketToken)} disabled={!scanTarget}>
                  <ScanLine className="size-4" aria-hidden /> {t('QR уншуулах (симуляц)', 'Scan QR (simulation)')}
                </Button>
              </div>
                </>
              )}

              {LIVE && <CameraScanner onCode={(code) => void submitToken(code)} />}
              <form
                className="flex flex-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitToken(token);
                }}
              >
                <label htmlFor="token" className="field-label">
                  {t('Токен гараар оруулах', 'Enter token manually')}
                </label>
                <p id="token-hint" className="field-hint mt-0.5">
                  {LIVE ? t('Тасалбарын кодыг бичих эсвэл USB сканнераар уншуулна.', 'Type the ticket code or scan it with a USB scanner.') : t('Формат: HTD-DEMO-XXXX · жижиг үсэг, зай хамаагүй', 'Format: HTD-DEMO-XXXX · case and spaces do not matter')}
                </p>
                <input
                  ref={inputRef}
                  id="token"
                  aria-describedby="token-hint"
                  autoComplete="off"
                  spellCheck={false}
                  className="input mt-2 font-mono text-lg tracking-wider uppercase"
                  placeholder={LIVE ? 'HTD-XXXX-XXXX-XXXX' : 'HTD-DEMO-A7F2'}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-lg mt-3">
                  {t('Check-in шалгах', 'Check in')}
                </button>

                {/* Figure–ground: the result is the loudest element on the screen */}
                <div aria-live="polite" className="mt-5">
                  {result && (
                    <div
                      key={`${result.token}-${result.seq}`}
                      className={cx(
                        'anim-stamp rounded-md border-2 p-4',
                        result.kind === 'ok' && 'border-success bg-success-soft text-success',
                        result.kind === 'duplicate' && 'border-warning bg-warning-soft text-warning',
                        result.kind === 'invalid' && 'border-danger bg-danger-soft text-danger',
                      )}
                    >
                      <p className="flex items-center gap-2 text-lg font-bold">
                        {result.kind === 'ok' ? <CircleCheck className="size-6" aria-hidden /> : result.kind === 'duplicate' ? <CircleAlert className="size-6" aria-hidden /> : <CircleX className="size-6" aria-hidden />}
                        {result.kind === 'ok' ? t('Зөвшөөрсөн', 'Admitted') : result.kind === 'duplicate' ? t('Давхар оролт', 'Duplicate entry') : t('Татгалзсан', 'Rejected')}
                      </p>
                      <p className="mt-1 text-sm font-medium text-charcoal">{t(result.message)}</p>
                      <p className="mt-1 font-mono text-xs text-charcoal/70">{result.token || t('(хоосон)', '(empty)')}</p>
                      {resultApplicant && resultApplicant.checkIn.checkedInAt && <AttendeeActions a={resultApplicant} />}
                    </div>
                  )}
                </div>
              </form>
            </div>
          </Panel>

          <Panel id="roster" title={t('Оролцогчид', 'Participants')} eyebrow={t(`${rows.length} хүлээн авсан · DEMO`, `${rows.length} accepted · DEMO`)} bodyClassName="p-0">
            <div className="border-b border-line p-4">
              <label htmlFor="q" className="sr-only">
                {t('Нэр эсвэл токеноор хайх', 'Search by name or token')}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input id="q" className="input pl-9" placeholder={t('Builder K эсвэл HTD-DEMO-…', 'Builder K or HTD-DEMO-…')} value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
            {rows.length === 0 ? (
              <div className="p-4">
                <EmptyState icon={<Search />} title={t('Хайлтад тохирох оролцогч алга', 'No participants match the search')} />
              </div>
            ) : (
              <div className="scroll-region max-h-[420px] overflow-auto" tabIndex={0} role="region" aria-label={t('Оролцогчдын хүснэгт', 'Participants table')}>
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="sticky top-0 bg-cream text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">{t('Оролцогч', 'Participant')}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">{t('Токен', 'Token')}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">{t('Төлөв', 'Status')}</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Merch</th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        <span className="sr-only">{t('Үйлдэл', 'Action')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((a) => {
                      const ci = checkInLabel(a);
                      return (
                        <tr key={a.id} className={cx(a.id === me?.id && 'bg-orange-soft/40')}>
                          <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{a.displayName}</td>
                          <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">{a.ticketToken}</td>
                          <td className="px-3 py-2.5">
                            <StatusTag tone={ci.tone}>{t(ci.label)}</StatusTag>
                          </td>
                          <td className="px-3 py-2.5">{a.checkIn.merch ? <StatusTag tone="success">{t('Авсан', 'Given')}</StatusTag> : <span className="text-muted">—</span>}</td>
                          <td className="px-3 py-2.5 text-right">
                            {a.checkIn.checkedInAt && !a.checkIn.checkedOutAt ? (
                              <button type="button" className="btn btn-sm btn-ghost px-2" onClick={() => act(A.checkOut(a.id))}>
                                <LogOut className="size-4" aria-hidden /> Check-out
                              </button>
                            ) : !a.checkIn.checkedInAt ? (
                              <button type="button" className="btn btn-sm btn-ghost px-2" onClick={() => submitToken(a.ticketToken)}>
                                Check-in
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <Panel id="log" title={t('Сүүлийн үйлдэл', 'Recent activity')} eyebrow={t('Энэ ширээ · DEMO', 'This desk · DEMO')}>
            {recent.length === 0 ? (
              <p className="text-sm text-muted">{t('Одоогоор үйлдэл алга.', 'No activity yet.')}</p>
            ) : (
              <ol className="space-y-2">
                {recent.map((x) => (
                  <li key={x.id} className="anim-rise flex items-start gap-3 text-sm">
                    <span className="w-11 shrink-0 font-mono text-xs text-muted">{x.at}</span>
                    <span
                      aria-hidden
                      className={cx(
                        'mt-1.5 size-2 shrink-0 rounded-[1px]',
                        x.kind === 'checkin' && 'bg-success',
                        x.kind === 'duplicate' && 'bg-warning',
                        x.kind === 'invalid' && 'bg-danger',
                        x.kind === 'checkout' && 'bg-cobalt',
                        x.kind === 'merch' && 'bg-orange',
                      )}
                    />
                    <span className="leading-5">{t(x.message)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel id="rules" title={t('Ширээний журам', 'Desk rules')} eyebrow={t('Санал', 'Proposed')} tone="dark">
            <ul className="space-y-2 text-sm leading-6 text-on-dark-muted">
              <li>• {t('QR-т зөвхөн зохиомол токен — нэр, утас байхгүй.', 'The QR holds only a fictional token — no name or phone.')}</li>
              <li>• {t('Давхар оролтыг автоматаар татгалзаж, ахлагчид мэдэгдэнэ.', 'Duplicate entries are rejected automatically and flagged to the lead.')}</li>
              <li>• {t('Бага насныхны check-out-ыг асран хамгаалагчийн журмаар (батлагдаагүй).', 'Minors check out under the guardian procedure (not approved yet).')}</li>
              <li>• {t('Сүлжээ тасарвал гараар бүртгэх нөөц хуудас (бодит системд).', 'A paper fallback sheet if the network drops (in a real system).')}</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function AttendeeActions({ a }: { a: Applicant }) {
  const { act } = useToast();
  const { t } = useLang();
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-current/20 pt-3">
      <Button size="sm" variant={a.checkIn.merch ? 'outline' : 'dark'} onClick={() => act(A.setFulfillment(a.id, 'merch', !a.checkIn.merch))} aria-pressed={a.checkIn.merch}>
        <Shirt className="size-4" aria-hidden /> {a.checkIn.merch ? t('Merch олгосон ✓', 'Merch given ✓') : t('Merch олгох', 'Give merch')}
      </Button>
      {!a.checkIn.checkedOutAt && (
        <Button size="sm" variant="ghost" onClick={() => act(A.checkOut(a.id))}>
          <LogOut className="size-4" aria-hidden /> Check-out
        </Button>
      )}
    </div>
  );
}
