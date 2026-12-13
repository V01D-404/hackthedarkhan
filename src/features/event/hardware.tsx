'use client';
// HTD 2027 hardware desk UI: kit reservations, 3D printer slots, engineering material declarations, the official
// submission form (rules §9), category-change requests (rules §4.1) and the organizer booth list.
// Presentation only: authorization, limits and audit live in src/server/darkhan-hardware.ts and the 0027 triggers.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Printer, Upload } from 'lucide-react';
import { categoryLabels, display } from '@/lib/darkhan';
import {
  detailFields,
  itemStateLabels,
  missingDetails,
  slotStateLabels,
  type HardwareInput,
  type ProjectDetails,
  type ReservationState,
} from '@/lib/darkhan-hardware';
import type { OrgHardware, TeamHardware } from '@/server/darkhan-hardware';

type Jsonify<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;
type TeamAll = Jsonify<TeamHardware>;
type TeamDesk = Extract<TeamAll, { inventory: unknown }>;
type OrgDesk = Jsonify<OrgHardware>;
type Category = keyof typeof categoryLabels;
export type HardwareActions = { run: (job: () => Promise<string | void>, to?: string) => Promise<void>; set: (m: string) => void; busy: boolean };

const API = '/api/v2/darkhan/hardware';
const clock = new Intl.DateTimeFormat('mn-MN', {
  timeZone: 'Asia/Ulaanbaatar',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const hhmm = new Intl.DateTimeFormat('mn-MN', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit', hour12: false });
const when = (iso: string | null | undefined) => (iso ? clock.format(new Date(iso)) : '');
const span = (a: string, b: string) => `${clock.format(new Date(a))}–${hhmm.format(new Date(b))}`;
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const onForm = (fn: (f: FormData, e: FormEvent<HTMLFormElement>) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  fn(new FormData(e.currentTarget), e);
};
/** `YYYY-MM-DDTHH:mm` typed in Ulaanbaatar time (UTC+8, no daylight saving) → ISO instant. */
const ulaanbaatar = (local: string) => new Date(local + ':00+08:00').toISOString();

async function hwop(input: HardwareInput) {
  const response = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
  return result as { id?: string };
}
async function eventApi(path: string, payload: unknown, method: string) {
  const response = await fetch('/api/v2/events/darkhan-os-2027/' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message?.mn ?? 'Үйлдэл амжилтгүй.');
  return result;
}

/** Live data for one space: loads on mount, refreshes every 20 s while the tab is visible and after each action. */
function useDesk<T>(space: 'app' | 'org') {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const load = useCallback(async () => {
    try {
      const response = await fetch(API + '?space=' + space, { cache: 'no-store' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message?.mn ?? 'Мэдээлэл ачаалж чадсангүй.');
      setState({ data: body.item as T });
    } catch (e) {
      setState((old) => ({ data: old.data, error: e instanceof Error ? e.message : 'Мэдээлэл ачаалж чадсангүй.' }));
    }
  }, [space]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);
  return { ...state, load };
}
function useAct(a: HardwareActions, load: () => Promise<void>) {
  return (input: HardwareInput, done: string, ask?: string) => {
    if (ask && !confirm(ask)) return;
    return a.run(async () => {
      try {
        await hwop(input);
      } finally {
        await load();
      }
      return done;
    });
  };
}
function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <div role="alert" className="notice">
      <p>{error}</p>
      <button type="button" onClick={retry}>
        Дахин ачаалах
      </button>
    </div>
  ) : (
    <p role="status" aria-live="polite">
      Ачаалж байна…
    </p>
  );
}
function Stale({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="notice">
      Шинэчлэх үед алдаа гарлаа: {error} Доорх мэдээлэл хуучирсан байж магадгүй.
    </p>
  ) : null;
}
const stateText = (kind: 'item' | 'slot', state: ReservationState) => (kind === 'item' ? itemStateLabels : slotStateLabels)[state];

// ───────────── participant: equipment tab ─────────────
export function HardwareApp({ a }: { a: HardwareActions }) {
  const { data: d, error, load } = useDesk<TeamAll>('app');
  const act = useAct(a, load);
  if (!d) return <Loading error={error} retry={load} />;
  if (!d.team) return <p className="notice">Баг бүрдүүлсний дараа тоног төхөөрөмж захиална.</p>;
  const t = d as TeamDesk;
  const slotsFull = t.printer.active >= t.printer.limit;
  return (
    <div className="grid gap-8">
      <Stale error={error} />
      {!t.open && (
        <p className="notice" role="note">
          Захиалгын хугацаа хаалттай. Олгосон төхөөрөмжөө зохион байгуулагчид буцааж өгнө үү.
        </p>
      )}
      <section aria-labelledby="hw-kits" className="grid gap-3">
        <h2 id="hw-kits">Arduino ба иж бүрдэл</h2>
        <p>Үлдэгдэл бодит цагаар шинэчлэгдэнэ. Захиалсныг зохион байгуулагчаас биечлэн авна.</p>
        {!t.inventory.length && <p>Одоогоор захиалах төхөөрөмж бүртгэгдээгүй.</p>}
        <ul className="grid gap-3" role="list">
          {t.inventory.map((i) => {
            const full = i.mine >= i.teamLimit;
            const out = i.available === 0;
            return (
              <li key={i.id}>
                <article aria-labelledby={'kit-' + i.id}>
                  <h3 id={'kit-' + i.id}>{i.name}</h3>
                  {i.note && <p>{i.note}</p>}
                  {i.supervised && <p>Ажилтны хяналттай хэсэгт ашиглана.</p>}
                  <p>
                    Үлдэгдэл <strong>{i.available}</strong> / {i.total} · Танай баг {i.mine}/{i.teamLimit}
                  </p>
                  {out && !full && <p role="note">Нөөц дууссан. Өөр баг цуцлах эсвэл буцаахад энд шууд харагдана.</p>}
                  <button
                    type="button"
                    disabled={!t.open || out || full}
                    aria-label={i.name + ' — багтаа захиалах'}
                    onClick={() => act({ action: 'reserve', itemId: i.id }, 'Захиаллаа. Зохион байгуулагчаас авна уу.')}
                  >
                    {full ? 'Багийн хязгаарт хүрсэн' : out ? 'Дууссан' : 'Багтаа захиалах'}
                  </button>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="hw-printer" className="grid gap-3">
        <h2 id="hw-printer">3D хэвлэлтийн цаг</h2>
        <p>
          Принтерийг зөвхөн ажилтны хяналттай ашиглана. Нэг баг {t.printer.limit} хүртэл идэвхтэй цагтай · Танайх{' '}
          {t.printer.active}/{t.printer.limit}. Цаг эхлэхээс өмнө цуцалж болно.
        </p>
        {!t.slots.length && <p>Нээлттэй хэвлэлтийн цаг алга.</p>}
        <ul className="grid gap-2" role="list">
          {t.slots.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                <strong>{span(x.startsAt, x.endsAt)}</strong> · {x.printer}
                {x.note && <> · {x.note}</>}
                <br />
                {x.state === 'mine' ? 'Танай баг захиалсан' : x.state === 'taken' ? 'Захиалагдсан' : x.started ? 'Эхэлсэн' : 'Сул'}
              </span>
              {x.state === 'free' && !x.started && (
                <button
                  type="button"
                  disabled={!t.open || slotsFull}
                  aria-label={span(x.startsAt, x.endsAt) + ' ' + x.printer + ' — цаг захиалах'}
                  onClick={() => act({ action: 'book', slotId: x.id }, 'Хэвлэлтийн цаг захиаллаа.')}
                >
                  {slotsFull ? 'Хязгаарт хүрсэн' : 'Цаг захиалах'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hw-mine" className="grid gap-3">
        <h2 id="hw-mine">Манай захиалгууд</h2>
        {!t.reservations.length && !t.bookings.length && <p>Захиалга алга.</p>}
        <ul className="grid gap-2" role="list">
          {t.reservations.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                {x.item} · <strong>{stateText('item', x.status)}</strong> · {when(x.createdAt)}
              </span>
              {x.status === 'reserved' && (
                <button
                  type="button"
                  onClick={() => act({ action: 'cancel', kind: 'item', id: x.id }, 'Захиалгыг цуцаллаа.', x.item + ' захиалгыг цуцлах уу?')}
                >
                  Цуцлах
                </button>
              )}
            </li>
          ))}
          {t.bookings.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                3D · {x.printer} · {span(x.startsAt, x.endsAt)} · <strong>{stateText('slot', x.status)}</strong>
              </span>
              {x.cancellable && (
                <button
                  type="button"
                  onClick={() => act({ action: 'cancel', kind: 'slot', id: x.id }, 'Цагийг цуцаллаа.', 'Хэвлэлтийн цагийг цуцлах уу?')}
                >
                  Цуцлах
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hw-declare" className="grid gap-3">
        <h2 id="hw-declare">Материал, багаж урьдчилан мэдүүлэх</h2>
        <p>
          Инженерчлэлийн багууд ашиглах эд анги, материал, багажаа урьдчилан мэдүүлнэ. Гагнуур, халаалт, зүсэлт зэрэг
          өндөр эрсдэлтэй багажийг зөвхөн зөвшөөрсөн хэсэгт насанд хүрсэн мэргэжилтний хяналтад ашиглана.
        </p>
        {t.materials && (
          <p role="status">
            {t.materials.reviewedAt ? `Зохион байгуулагч хянасан · ${when(t.materials.reviewedAt)}` : 'Хянагдаж байна'}
            {t.materials.reviewNote && ` · ${t.materials.reviewNote}`}
          </p>
        )}
        <form
          key={t.materials?.revision ?? 0}
          onSubmit={onForm((f) =>
            act(
              { action: 'declare', parts: text(f, 'parts'), tools: text(f, 'tools'), risky: f.has('risky'), expectedRevision: t.materials?.revision ?? 0 },
              'Жагсаалтыг хадгаллаа. Зохион байгуулагч хянана.',
            ),
          )}
        >
          <label>
            Эд анги, материал (жишээ нь: Arduino Uno, 2 servo мотор, 1 м утас)
            <textarea name="parts" required minLength={2} maxLength={2000} defaultValue={t.materials?.parts} disabled={!t.open} />
          </label>
          <label>
            Авчрах багаж
            <textarea name="tools" maxLength={1000} defaultValue={t.materials?.tools} disabled={!t.open} />
          </label>
          <label>
            <input type="checkbox" name="risky" defaultChecked={t.materials?.risky} disabled={!t.open} /> Гагнуур, халаалт,
            зүсэлт эсвэл өндөр чадлын багаж хэрэгтэй
          </label>
          <button type="submit" disabled={!t.open}>
            Жагсаалт хадгалах
          </button>
        </form>
      </section>
    </div>
  );
}

// ───────────── participant: project submission (rules §9) ─────────────
type ProjectView = {
  title: string;
  summary: string;
  category: Category | null;
  details?: ProjectDetails | null;
  revision: number;
  booth: number | null;
} | null;
const missingLabel = (key: string) =>
  key === 'link' ? 'Код эсвэл зураг/тэмдэглэлийн холбоос' : detailFields.find(([k]) => k === key)?.[1] ?? key;

export function ProjectSubmission({ project, a }: { project?: ProjectView; a: HardwareActions }) {
  const submitted = !!project?.booth;
  const read = (f: FormData) => {
    const details: ProjectDetails = Object.fromEntries(detailFields.map(([k]) => [k, text(f, k)]));
    details.codeUrl = text(f, 'codeUrl');
    details.mediaUrl = text(f, 'mediaUrl');
    return { title: text(f, 'title'), summary: text(f, 'summary'), category: text(f, 'category'), details };
  };
  return (
    <div className="grid gap-8">
      <form
        onSubmit={onForm((f, e) => {
          const intent = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? 'submit';
          const draft = read(f);
          if (!display.safeParse(draft.title).success || /@|(?:\d[ -]*){8}/.test(draft.summary))
            return a.set('Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.');
          if (!(draft.category in categoryLabels)) return a.set('Төслийн чиглэлээ сонгоно уу.');
          const missing = missingDetails(draft.details);
          if (intent === 'submit' && missing.length) return a.set('Дутуу: ' + missing.map(missingLabel).join(', ') + '.');
          a.run(
            async () => {
              const saved = await eventApi('project', { ...draft, expectedRevision: project?.revision ?? 0 }, 'PUT');
              if (intent !== 'submit') return 'Ноорог хадгаллаа. Лангууны дугаар илгээсний дараа гарна.';
              await eventApi('submissions', { expectedRevision: saved.item.revision }, 'POST');
            },
            intent === 'submit' ? '?role=app&tab=booth' : undefined,
          );
        })}
        className="grid gap-3"
      >
        <p>
          Нэг баг нэг төсөл илгээнэ. Хугацаа дуусахад илгээсэн хувилбар царцна. Дахин илгээхэд лангууны дугаар өөрчлөгдөхгүй.
          Шүүгч томилогдсоны дараа өөрчлөх боломжгүй. Нэр, утас, имэйл зэрэг хувийн мэдээлэл бүү бичээрэй.
        </p>
        <label>
          Төслийн нэр
          <input required name="title" defaultValue={project?.title} minLength={2} maxLength={80} />
        </label>
        <label>
          Чиглэл
          <select required name="category" defaultValue={project?.category ?? ''} disabled={submitted} aria-describedby="category-help">
            <option value="">Сонгоно уу</option>
            {Object.entries(categoryLabels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {submitted && <input type="hidden" name="category" value={project?.category ?? ''} />}
        <p id="category-help">
          {submitted
            ? 'Илгээсний дараа чиглэлийг хугацаа дуусахаас өмнө, зохион байгуулагчийн зөвшөөрлөөр зөвхөн нэг удаа солино.'
            : 'Анх илгээхээс өмнө чиглэлээ чөлөөтэй сольж болно.'}
        </p>
        <label>
          Товч танилцуулга
          <textarea required name="summary" defaultValue={project?.summary} maxLength={4000} />
        </label>
        {detailFields.map(([key, label, hint]) => (
          <label key={key}>
            {label}
            <textarea name={key} defaultValue={project?.details?.[key] ?? ''} maxLength={key === 'mentorHelp' || key === 'ai' || key === 'future' ? 800 : 1500} aria-describedby={'hint-' + key} />
            <small id={'hint-' + key}>{hint}</small>
          </label>
        ))}
        <fieldset className="grid gap-3">
          <legend>Холбоос (дор хаяж нэг)</legend>
          <label>
            Кодын холбоос (GitHub гэх мэт, https://)
            <input type="url" name="codeUrl" inputMode="url" pattern="https://.*" maxLength={300} defaultValue={project?.details?.codeUrl ?? ''} />
          </label>
          <label>
            Биет төслийн зураг, туршилтын тэмдэглэлийн холбоос (https://)
            <input type="url" name="mediaUrl" inputMode="url" pattern="https://.*" maxLength={300} defaultValue={project?.details?.mediaUrl ?? ''} />
          </label>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button type="submit" value="draft">
            Ноорог хадгалах
          </button>
          <button type="submit" value="submit" className="primary">
            <Upload className="inline size-5" aria-hidden /> Төсөл илгээх
          </button>
        </div>
      </form>
      {submitted && <CategoryChange a={a} />}
    </div>
  );
}

function CategoryChange({ a }: { a: HardwareActions }) {
  const { data, error, load } = useDesk<TeamAll>('app');
  const act = useAct(a, load);
  if (!data) return <Loading error={error} retry={load} />;
  const c = data.team ? (data as TeamDesk).category : null;
  if (!c?.current) return null;
  const status = { pending: 'Хянагдаж байна', approved: 'Зөвшөөрсөн', rejected: 'Татгалзсан', withdrawn: 'Буцаасан' };
  return (
    <section aria-labelledby="cat-change" className="grid gap-3">
      <h2 id="cat-change">Чиглэл солих хүсэлт</h2>
      <p>Одоогийн чиглэл · {categoryLabels[c.current]}</p>
      {c.changes.map((x) => (
        <p key={x.id}>
          {categoryLabels[x.from]} → {categoryLabels[x.to]} · <strong>{status[x.status]}</strong> · {when(x.createdAt)}{' '}
          {x.status === 'pending' && (
            <button type="button" onClick={() => act({ action: 'categoryWithdraw', id: x.id }, 'Хүсэлтийг буцаалаа.')}>
              Буцаах
            </button>
          )}
        </p>
      ))}
      {c.canRequest ? (
        <form
          onSubmit={onForm((f) =>
            act({ action: 'categoryRequest', to: text(f, 'to') as Category, reason: text(f, 'reason') }, 'Хүсэлт илгээлээ. Зохион байгуулагч шийдвэрлэнэ.'),
          )}
        >
          <label>
            Шинэ чиглэл
            <select name="to" required defaultValue="">
              <option value="">Сонгоно уу</option>
              {Object.entries(categoryLabels)
                .filter(([id]) => id !== c.current)
                .map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Шалтгаан
            <textarea name="reason" required minLength={5} maxLength={500} />
          </label>
          <button type="submit">Хүсэлт илгээх</button>
        </form>
      ) : (
        <p>Чиглэлийг нэг л удаа, хугацаа дуусахаас өмнө солих боломжтой.</p>
      )}
    </section>
  );
}

// ───────────── organizer: equipment tab ─────────────
export function HardwareOrg({ a }: { a: HardwareActions }) {
  const { data: d, error, load } = useDesk<OrgDesk>('org');
  const act = useAct(a, load);
  if (!d) return <Loading error={error} retry={load} />;
  const activeQueue = d.reservations.filter((x) => x.status === 'reserved' || x.status === 'handed_out');
  const history = d.reservations.filter((x) => x.status === 'returned' || x.status === 'cancelled');
  const itemFields = (i?: OrgDesk['inventory'][number]) => (
    <div className="grid gap-2 sm:grid-cols-2">
      <label>
        Нэр
        <input name="name" required minLength={2} maxLength={80} defaultValue={i?.name} autoComplete="off" />
      </label>
      <label>
        Нийт тоо
        <input name="total" type="number" required min={i ? i.reserved + i.handedOut : 0} max={500} defaultValue={i?.total ?? 1} />
      </label>
      <label>
        Нэг багт дээд тал нь
        <input name="teamLimit" type="number" required min={1} max={20} defaultValue={i?.teamLimit ?? 1} />
      </label>
      <label>
        Тэмдэглэл
        <input name="note" maxLength={300} defaultValue={i?.note} />
      </label>
      <label className="sm:col-span-2">
        <input type="checkbox" name="supervised" defaultChecked={i?.supervised} /> Ажилтны хяналттай ашиглана
      </label>
    </div>
  );
  const item = (f: FormData, id?: string): HardwareInput => ({
    action: 'item',
    ...(id ? { id } : {}),
    name: text(f, 'name'),
    note: text(f, 'note'),
    total: Number(f.get('total')),
    teamLimit: Number(f.get('teamLimit')),
    supervised: f.has('supervised'),
  });
  return (
    <div className="grid gap-8">
      <Stale error={error} />
      <section aria-labelledby="org-kits" className="grid gap-4">
        <h2 id="org-kits">Нөөц</h2>
        <p>Нийт тоог захиалсан болон олгосон тооноос бууруулах боломжгүй. Үлдэгдэл бодит цагаар шинэчлэгдэнэ.</p>
        {!d.inventory.length && <p>Төхөөрөмж бүртгэгдээгүй. Доороос нэмнэ үү.</p>}
        {d.inventory.map((i) => (
          <form key={i.id + i.updatedAt} onSubmit={onForm((f) => act(item(f, i.id), 'Хадгаллаа.'))} aria-label={i.name}>
            <h3>{i.name}</h3>
            <p>
              Үлдэгдэл <strong>{i.available}</strong> / {i.total} · Захиалсан {i.reserved} · Олгосон {i.handedOut}
              {i.available === 0 && ' · Дууссан'}
            </p>
            {itemFields(i)}
            <button type="submit">Хадгалах</button>
          </form>
        ))}
        <details open={!d.inventory.length}>
          <summary>Шинэ төхөөрөмж, иж бүрдэл нэмэх</summary>
          <form key={d.inventory.length} onSubmit={onForm((f) => act(item(f), 'Нэмлээ.'))}>
            {itemFields()}
            <button type="submit">Нэмэх</button>
          </form>
        </details>
      </section>

      <section aria-labelledby="org-queue" className="grid gap-3">
        <h2 id="org-queue">Захиалгын дараалал</h2>
        {!activeQueue.length && <p>Идэвхтэй захиалга алга.</p>}
        <ul className="grid gap-2" role="list">
          {activeQueue.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                <strong>{x.team}</strong> · {x.item} · {stateText('item', x.status)} · {when(x.status === 'handed_out' ? x.handedOutAt : x.createdAt)}
              </span>
              <span className="flex flex-wrap gap-2">
                {x.status === 'reserved' ? (
                  <>
                    <button type="button" className="primary" onClick={() => act({ action: 'advance', kind: 'item', id: x.id, to: 'handed_out' }, 'Олгосныг бүртгэлээ.')}>
                      Олгох
                    </button>
                    <button type="button" onClick={() => act({ action: 'advance', kind: 'item', id: x.id, to: 'cancelled' }, 'Цуцаллаа.', x.team + ' — ' + x.item + ' захиалгыг цуцлах уу?')}>
                      Цуцлах
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => act({ action: 'advance', kind: 'item', id: x.id, to: 'returned' }, 'Буцааж авснаа бүртгэлээ.')}>
                    Буцааж авсан
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {!!history.length && (
          <details>
            <summary>Түүх · {history.length}</summary>
            <ul role="list">
              {history.map((x) => (
                <li key={x.id}>
                  {x.team} · {x.item} · {stateText('item', x.status)} · {when(x.closedAt)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="org-slots" className="grid gap-3">
        <h2 id="org-slots">3D хэвлэлтийн цаг</h2>
        <form
          onSubmit={onForm((f) => {
            const day = text(f, 'day');
            act(
              { action: 'slot', printer: text(f, 'printer'), startsAt: ulaanbaatar(day + 'T' + text(f, 'start')), endsAt: ulaanbaatar(day + 'T' + text(f, 'end')), note: text(f, 'note') },
              'Цаг нэмлээ.',
            );
          })}
          className="grid gap-2 sm:grid-cols-2"
        >
          <label>
            Принтер
            <input name="printer" required maxLength={60} defaultValue={d.slots[0]?.printer ?? '3D принтер 1'} />
          </label>
          <label>
            Өдөр (Улаанбаатарын цагаар)
            <input name="day" type="date" required defaultValue="2027-03-13" />
          </label>
          <label>
            Эхлэх
            <input name="start" type="time" required />
          </label>
          <label>
            Дуусах
            <input name="end" type="time" required />
          </label>
          <label className="sm:col-span-2">
            Хяналтын тэмдэглэл
            <input name="note" maxLength={300} defaultValue="Ажилтны хяналттай" />
          </label>
          <button type="submit">Цаг нэмэх</button>
        </form>
        {!d.slots.length && <p>Хэвлэлтийн цаг үүсгээгүй.</p>}
        <ul className="grid gap-2" role="list">
          {d.slots.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                <strong>{span(x.startsAt, x.endsAt)}</strong> · {x.printer} {x.note && '· ' + x.note}
                <br />
                {x.closedAt ? 'Хаасан' : x.booking ? `${x.booking.team} · ${stateText('slot', x.booking.status)}` : 'Сул'}
              </span>
              {!x.closedAt && (
                <span className="flex flex-wrap gap-2">
                  {x.booking?.status === 'reserved' && (
                    <>
                      <button type="button" onClick={() => act({ action: 'advance', kind: 'slot', id: x.booking!.id, to: 'handed_out' }, 'Хэвлэлт эхэллээ.')}>
                        Эхлүүлэх
                      </button>
                      <button type="button" onClick={() => act({ action: 'advance', kind: 'slot', id: x.booking!.id, to: 'cancelled' }, 'Захиалгыг цуцаллаа.', 'Энэ багийн цагийг цуцлах уу?')}>
                        Цуцлах
                      </button>
                    </>
                  )}
                  {x.booking?.status === 'handed_out' && (
                    <button type="button" onClick={() => act({ action: 'advance', kind: 'slot', id: x.booking!.id, to: 'returned' }, 'Дууссаныг бүртгэлээ.')}>
                      Дууссан
                    </button>
                  )}
                  {!x.booking && (
                    <button type="button" onClick={() => act({ action: 'closeSlot', id: x.id }, 'Цагийг хаалаа.', 'Энэ цагийг хаах уу?')}>
                      Хаах
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="org-materials" className="grid gap-3">
        <h2 id="org-materials">Материалын мэдүүлэг</h2>
        {!d.materials.length && <p>Мэдүүлэг ирээгүй.</p>}
        {d.materials.map((m) => (
          <form key={m.teamId + m.revision} onSubmit={onForm((f) => act({ action: 'review', teamId: m.teamId, note: text(f, 'note') }, 'Хянасан гэж тэмдэглэлээ.'))}>
            <h3>
              {m.team} {m.risky && <span className="notice">Өндөр эрсдэлтэй багаж</span>}
            </h3>
            <p className="whitespace-pre-wrap">{m.parts}</p>
            {m.tools && <p className="whitespace-pre-wrap">Багаж · {m.tools}</p>}
            <p>{m.reviewedAt ? `Хянасан · ${when(m.reviewedAt)}` : `Хянаагүй · ${when(m.updatedAt)}`}</p>
            <label>
              Тэмдэглэл
              <input name="note" maxLength={300} defaultValue={m.reviewNote} />
            </label>
            <button type="submit">Хянасан</button>
          </form>
        ))}
      </section>
    </div>
  );
}

// ───────────── organizer: EXPO booths ─────────────
export function BoothBoard({ a }: { a: HardwareActions }) {
  const { data: d, error, load } = useDesk<OrgDesk>('org');
  const act = useAct(a, load);
  if (!d) return <Loading error={error} retry={load} />;
  const pending = d.categoryRequests.filter((x) => x.status === 'pending');
  return (
    <div className="grid gap-8">
      <Stale error={error} />
      <style>{`@media print { body * { visibility: hidden !important; } .booth-print, .booth-print * { visibility: visible !important; } .booth-print { position: absolute; inset: 0 auto auto 0; width: 100%; } .booth-print button { display: none; } }`}</style>
      <section aria-labelledby="booth-list" className="booth-print grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="booth-list">EXPO лангуу · {d.booths.length}</h2>
          <button type="button" onClick={() => window.print()} disabled={!d.booths.length}>
            <Printer className="inline size-5" aria-hidden /> Хэвлэх
          </button>
        </div>
        <p>
          Лангууны дугаарыг баг анх төслөө илгээх үед дарааллаар нэг удаа олгоно; дахин илгээхэд өөрчлөгдөхгүй. Илгээгээгүй баг ·{' '}
          {d.teamsWithoutBooth}
        </p>
        {!d.booths.length ? (
          <p>Одоогоор төсөл илгээсэн баг алга.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <caption className="sr-only">EXPO лангууны жагсаалт</caption>
              <thead>
                <tr>
                  <th scope="col">Лангуу</th>
                  <th scope="col">Баг</th>
                  <th scope="col">Төсөл</th>
                  <th scope="col">Чиглэл</th>
                  <th scope="col">Илгээсэн</th>
                </tr>
              </thead>
              <tbody>
                {d.booths.map((x) => (
                  <tr key={x.booth}>
                    <th scope="row" className="font-display">
                      booth-{x.booth}
                    </th>
                    <td>{x.team}</td>
                    <td>{x.title}</td>
                    <td>{x.category ? categoryLabels[x.category] : '—'}</td>
                    <td>{when(x.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="cat-requests" className="grid gap-3">
        <h2 id="cat-requests">Чиглэл солих хүсэлт · {pending.length}</h2>
        <p>Баг илгээсний дараа чиглэлээ хугацаа дуусахаас өмнө зөвхөн нэг удаа солино. Зөвшөөрөхөд илгээсэн хувилбар шинэ чиглэлтэй шинэчлэгдэнэ.</p>
        {!d.categoryRequests.length && <p>Хүсэлт алга.</p>}
        <ul className="grid gap-2" role="list">
          {d.categoryRequests.map((x) => (
            <li key={x.id} className="grid gap-1 border-b border-line py-2">
              <span>
                <strong>{x.team}</strong> {x.booth && '· booth-' + x.booth} · {categoryLabels[x.from]} → {categoryLabels[x.to]} · {when(x.createdAt)}
              </span>
              <span className="whitespace-pre-wrap">{x.reason}</span>
              {x.status === 'pending' ? (
                <span className="flex flex-wrap gap-2">
                  <button type="button" className="primary" onClick={() => act({ action: 'categoryDecision', id: x.id, approve: true }, 'Зөвшөөрлөө.', x.team + ' багийн чиглэлийг солих уу?')}>
                    Зөвшөөрөх
                  </button>
                  <button type="button" onClick={() => act({ action: 'categoryDecision', id: x.id, approve: false }, 'Татгалзлаа.')}>
                    Татгалзах
                  </button>
                </span>
              ) : (
                <span>{{ approved: 'Зөвшөөрсөн', rejected: 'Татгалзсан', withdrawn: 'Баг буцаасан', pending: '' }[x.status]}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
