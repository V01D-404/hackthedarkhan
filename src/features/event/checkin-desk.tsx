'use client';
import { sound } from '@/components/motion/sound';
// Phone-first check-in desk for the `checkin` space (package `access`). Business rules stay on the server
// (`checkinScan` → `scanTicket`); this file only presents direction, scanning, results and live totals.
import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraScanner } from '@/features/checkin/camera-scanner';
import type { CheckinBoard, ScanResult, ScanState } from '@/server/darkhan-checkin';

const API = '/api/v2/darkhan/access';
const CODE = /^HTD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

const states: Record<ScanState, { title: string; tone: 'ok' | 'info' | 'warn' | 'bad'; hint?: string }> = {
  checked_in: { title: 'Ирц бүртгэгдлээ', tone: 'ok' },
  re_entry: { title: 'Дахин орлоо', tone: 'ok', hint: 'Өмнө нь гарсан оролцогч буцаж орсныг бүртгэлээ.' },
  already_in: { title: 'Аль хэдийн дотор байна', tone: 'info', hint: 'Ирц өмнө бүртгэгдсэн. Дахин бүртгэх шаардлагагүй.' },
  checked_out: { title: 'Гарсныг бүртгэлээ', tone: 'ok' },
  already_out: { title: 'Гарсныг өмнө бүртгэсэн', tone: 'info' },
  not_checked_in: { title: 'Ирц бүртгэгдээгүй', tone: 'warn', hint: 'Энэ оролцогч ороогүй байна. «Ирэх» горимоор эхлээд ирцийг бүртгэнэ үү.' },
  invalid: { title: 'Хүчингүй код', tone: 'bad', hint: 'Тасалбар олдсонгүй. Кодыг дахин шалгах эсвэл зохион байгуулагчид хандана уу.' },
  not_accepted: { title: 'Оролцох эрх баталгаажаагүй', tone: 'bad', hint: 'Нэвтрүүлэхгүй. Зохион байгуулагчид хандана уу.' },
};
const toneClass = {
  ok: 'border-success bg-success-soft',
  info: 'border-cobalt bg-cobalt-soft',
  warn: 'border-warning bg-warning-soft',
  bad: 'border-danger bg-danger-soft',
};
const kinds = { in: 'Орсон', out: 'Гарсан', re_entry: 'Дахин орсон' };
const time = (iso: string) => new Date(iso).toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' });

async function call<T>(init?: RequestInit): Promise<T> {
  const res = await fetch(API, { cache: 'no-store', ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) throw new Error(body?.message?.mn ?? 'Сүлжээний алдаа. Дахин оролдоно уу.');
  return body.item as T;
}

export function CheckinDesk({ live }: { live: boolean }) {
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [board, setBoard] = useState<CheckinBoard | null>(null);
  const [boardError, setBoardError] = useState('');
  const [code, setCode] = useState('');
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    try {
      setBoard(await call<CheckinBoard>());
      setBoardError('');
    } catch (e) {
      setBoardError(e instanceof Error ? e.message : 'Тоо ачаалсангүй.');
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  const scan = async (raw: string) => {
    const token = raw.trim().toUpperCase();
    setError('');
    if (!CODE.test(token)) {
      setResult(null);
      sound('error');
      setError('Код HTD-XXXX-XXXX-XXXX хэлбэртэй байна.');
      return;
    }
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const item = await call<ScanResult>({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, direction }),
      });
      setResult(item);
      const tone = states[item.state].tone;
      sound(tone === 'ok' ? 'saved' : tone === 'info' ? 'repeat' : 'error');
      setCode('');
      void refresh();
    } catch (e) {
      setResult(null);
      sound('error');
      setError(e instanceof Error ? e.message : 'Дахин оролдоно уу.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const view = result ? states[result.state] : null;
  const exit = result && (result.state === 'checked_out' || result.state === 'already_out');
  return (
    <div className="grid min-w-0 gap-4">
      {!live && (
        <p className="notice" role="status">
          Ирц авах үе эхлээгүй. Зохион байгуулагч арга хэмжээг эхлүүлсний дараа уншуулна.
        </p>
      )}
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 font-semibold">Бүртгэлийн чиглэл</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['in', 'out'] as const).map((v) => (
            <label
              key={v}
              className={
                '!m-0 flex min-h-20 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-charcoal text-2xl font-black ' +
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cobalt ' +
                (direction === v ? 'bg-charcoal text-paper' : 'bg-paper')
              }
            >
              <input
                type="radio"
                name="direction"
                value={v}
                checked={direction === v}
                onChange={() => {
                  setDirection(v);
                  setResult(null);
                  setError('');
                }}
                className="size-6 accent-orange"
              />
              {v === 'in' ? 'Ирэх' : 'Гарах'}
            </label>
          ))}
        </div>
      </fieldset>
      {direction === 'out' && (
        <p className="notice !m-0">
          18 нас хүрээгүй оролцогчийг баталсан журмын дагуу асран хамгаалагч эсвэл зөвшөөрөгдсөн хүнд хүлээлгэн өгсний
          дараа гарсныг бүртгэнэ.
        </p>
      )}
      <div id="checkin-result" role="status" aria-atomic="true" className="min-h-0">
        {view && result && (
          <div className={'rounded-lg border-4 p-4 ' + toneClass[view.tone]}>
            <p className="!m-0 font-display text-3xl font-black">{view.title}</p>
            {result.name && <p className="!mt-1 !mb-0 text-xl font-bold">{result.name}</p>}
            {result.at && <p className="!mt-1 !mb-0 text-sm">{time(result.at)}</p>}
            {view.hint && <p className="!mt-2 !mb-0">{view.hint}</p>}
            {exit && result.minor && (
              <p className="!mt-2 !mb-0 font-semibold">
                Насанд хүрээгүй оролцогч: асран хамгаалагч эсвэл зөвшөөрөгдсөн хүнд хүлээлгэн өгсөн эсэхийг шалгана уу.
              </p>
            )}
          </div>
        )}
        {error && (
          <p className="rounded-lg border-4 border-danger bg-danger-soft p-4 font-semibold">
            {error}
          </p>
        )}
        {busy && <p className="!m-0 font-semibold">Шалгаж байна…</p>}
      </div>
      {live && (
        <>
          <CameraScanner onCode={(value) => void scan(value)} />
          <form
            className="!border-0 !p-0"
            onSubmit={(e) => {
              e.preventDefault();
              void scan(code);
            }}
          >
            <label className="!mt-0">
              Тасалбарын код гараар
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                name="token"
                placeholder="HTD-XXXX-XXXX-XXXX"
                aria-describedby="checkin-code-hint"
                className="font-mono text-lg tracking-wider"
              />
            </label>
            <p id="checkin-code-hint" className="!-mt-2 text-sm">Камер уншихгүй бол тасалбар дээрх кодыг бичнэ үү.</p>
            <button type="submit" className="w-full sm:w-auto" disabled={busy}>
              {direction === 'in' ? 'Ирц бүртгэх' : 'Гарсныг бүртгэх'}
            </button>
          </form>
        </>
      )}
      <section aria-labelledby="checkin-totals" className="min-w-0">
        <h2 id="checkin-totals" className="!text-2xl">Одоогийн байдал</h2>
        {boardError && <p role="status" className="text-danger">{boardError}</p>}
        {!board && !boardError && <p>Ачаалж байна…</p>}
        {board && (
          <dl className="m-0 grid grid-cols-3 gap-2">
            {(
              [
                ['Дотор', board.onSite],
                ['Гарсан', board.checkedOut],
                ['Ирээгүй', board.notArrived],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="rounded-md border border-charcoal p-2 text-center">
                <dt className="text-sm">{label}</dt>
                <dd className="m-0 font-display text-3xl font-black">{n}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <section aria-labelledby="checkin-recent" className="min-w-0">
        <h2 id="checkin-recent" className="!text-2xl">Миний сүүлийн уншуулалт</h2>
        {board && !board.recent.length && <p>Одоогоор уншуулалт алга.</p>}
        {board && board.recent.length > 0 && (
          <ol className="m-0 grid list-none gap-1 p-0">
            {board.recent.map((r, i) => (
              <li key={r.at + i} className="flex justify-between gap-2 border-t border-line-strong py-2">
                <span className="min-w-0 font-semibold">{r.name}</span>
                <span className="shrink-0 text-sm">
                  {kinds[r.kind]} · {time(r.at)}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-sm">Зөвхөн нэр харагдана. Холбоо барих болон асран хамгаалагчийн мэдээлэл энд гарахгүй.</p>
      </section>
    </div>
  );
}
