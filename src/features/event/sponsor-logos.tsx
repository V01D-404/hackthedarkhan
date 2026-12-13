'use client';
// Sponsor logos: upload (sponsor home, or organizer on a sponsor's behalf), status for the sponsor,
// organizer review (approve / reject with reason), deterministic display order and alt/link edits.
// Server rules: src/server/darkhan-sponsors.ts. Only approved logos ever reach the public strip.
import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import { LOGO_MAX_BYTES, LOGO_STATUS, LOGO_TYPES } from '@/lib/orgops';
import { orgop, type TaskActions } from './tasks';

type LogoView = {
  asset: string;
  alt: string;
  link: string;
  status: keyof typeof LOGO_STATUS;
  reason: string;
  position: number;
};
const accept = LOGO_TYPES.join(',');
const src = (asset: string) => '/api/v2/logos/' + asset;

function Upload({ a, organizer }: { a: TaskActions; organizer: boolean }) {
  return (
    <form
      aria-label="Лого оруулах"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const file = f.get('image');
        const name = String(f.get('alt') ?? '').trim();
        void a.run(async () => {
          if (!(file instanceof File) || !file.size) throw new Error('Логоны файлаа сонгоно уу.');
          if (!(LOGO_TYPES as readonly string[]).includes(file.type)) throw new Error('Зөвхөн PNG, WebP эсвэл SVG файл.');
          if (file.size > LOGO_MAX_BYTES) throw new Error('Файл 512 КБ-аас бага байх ёстой.');
          const res = await fetch('/api/v2/logos/new', {
            method: 'POST',
            body: file,
            headers: { 'content-type': file.type, 'x-logo-alt': encodeURIComponent(name) },
          });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message?.mn ?? 'Лого оруулж чадсангүй.');
          form.reset();
          return 'Лого орлоо. Зохион байгуулагч шалгаж баталсны дараа нүүр хуудсанд харагдана.';
        });
      }}
    >
      <label>
        Лого · PNG, WebP эсвэл SVG · 512 КБ хүртэл · тал бүр 16–2048 пиксел
        <input type="file" name="image" required accept={accept} />
      </label>
      <p className="text-sm">
        SVG-г аюулгүй байдлын үүднээс PNG болгон хувиргана. Скрипт, гадаад холбоос, суулгасан зурагтай SVG хүлээн авахгүй.
      </p>
      <label>
        {organizer ? 'Түншийн нэр' : 'Байгууллагын нэр (лого доор харагдах тайлбар)'}
        <input name="alt" required minLength={2} maxLength={80} />
      </label>
      <button type="submit">Лого илгээх</button>
    </form>
  );
}

function Preview({ logo }: { logo: LogoView }) {
  return (
    <Image
      unoptimized
      width={160}
      height={80}
      className="h-20 w-40 border bg-paper object-contain p-2"
      src={src(logo.asset)}
      alt={logo.alt}
    />
  );
}

/** Sponsor home: upload and the status of my own logos (with the organizer's reason when rejected). */
export function SponsorLogos({ logos, a }: { logos: LogoView[]; a: TaskActions }) {
  return (
    <section aria-labelledby="sponsor-logos">
      <h2 id="sponsor-logos">Манай лого</h2>
      <p>Батлагдсан лого нүүр хуудасны «Батлагдсан түншүүд» хэсэгт харагдана. Хянагдаж буй лого нийтэд харагдахгүй.</p>
      <Upload a={a} organizer={false} />
      {!logos.length && <p>Одоогоор лого илгээгээгүй байна.</p>}
      <ul className="grid gap-2">
        {logos.map((l) => (
          <li key={l.asset} className="flex flex-wrap items-center gap-3 border p-3">
            <Preview logo={l} />
            <div className="min-w-0">
              <p className="font-semibold break-words">{l.alt}</p>
              <p>{LOGO_STATUS[l.status]}</p>
              {l.status === 'rejected' && l.reason && <p className="text-danger">Шалтгаан · {l.reason}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Review({ logo, a }: { logo: LogoView; a: TaskActions }) {
  const [rejecting, reject] = useState(false);
  const decide = (decision: 'approved' | 'rejected' | 'pending', reason = '') =>
    a.run(async () => {
      await orgop({ op: 'logo-review', asset: logo.asset, decision, reason });
      return decision === 'approved' ? 'Батлагдлаа. Нүүр хуудсанд харагдана.' : decision === 'rejected' ? 'Татгалзлаа.' : 'Нийтлэлээс хаслаа.';
    });
  return (
    <>
      <p className="flex flex-wrap gap-2">
        {logo.status !== 'approved' && (
          <button type="button" onClick={() => void decide('approved')}>
            Батлах, нийтлэх
          </button>
        )}
        {logo.status === 'approved' && (
          <button type="button" onClick={() => confirm('Нүүр хуудаснаас хасах уу?') && void decide('pending')}>
            Нийтлэлээс хасах
          </button>
        )}
        {logo.status !== 'rejected' && (
          <button type="button" aria-expanded={rejecting} onClick={() => reject(!rejecting)}>
            Татгалзах
          </button>
        )}
      </p>
      {rejecting && (
        <form
          aria-label={'Татгалзах: ' + logo.alt}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            void decide('rejected', String(new FormData(e.currentTarget).get('reason') ?? '').trim());
          }}
        >
          <label>
            Татгалзсан шалтгаан (түншид харагдана)
            <input name="reason" required minLength={3} maxLength={300} />
          </label>
          <button type="submit">Татгалзсанаа илгээх</button>
        </form>
      )}
    </>
  );
}

function Edit({ logo, a }: { logo: LogoView; a: TaskActions }) {
  return (
    <details>
      <summary>Нэр, холбоос засах</summary>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void a.run(async () => {
            await orgop({
              op: 'logo-edit',
              asset: logo.asset,
              alt: String(f.get('alt') ?? '').trim(),
              link: String(f.get('link') ?? '').trim(),
            });
            return 'Хадгаллаа.';
          });
        }}
      >
        <label>
          Түншийн нэр
          <input name="alt" required minLength={2} maxLength={80} defaultValue={logo.alt} />
        </label>
        <label>
          Холбоос (https, заавал биш)
          <input type="url" name="link" placeholder="https://" maxLength={300} defaultValue={logo.link} />
        </label>
        <button type="submit">Хадгалах</button>
      </form>
    </details>
  );
}

/** Organizer `logos` tab: upload on a sponsor's behalf, review queue, public order with up/down. */
export function LogoBoard({ logos, a }: { logos: LogoView[]; a: TaskActions }) {
  const approved = logos.filter((l) => l.status === 'approved');
  const pending = logos.filter((l) => l.status === 'pending');
  const rejected = logos.filter((l) => l.status === 'rejected');
  const move = (logo: LogoView, direction: 'up' | 'down') =>
    void a.run(async () => {
      await orgop({ op: 'logo-move', asset: logo.asset, direction });
      return 'Дараалал шинэчлэгдлээ.';
    });
  return (
    <>
      <details>
        <summary>Түншийн өмнөөс лого оруулах</summary>
        <Upload a={a} organizer />
      </details>
      <h2>Хянах · {pending.length}</h2>
      {!pending.length && <p>Хянах лого алга.</p>}
      <ul className="grid gap-2">
        {pending.map((l) => (
          <li key={l.asset} className="border p-3">
            <div className="flex flex-wrap items-center gap-3">
              <Preview logo={l} />
              <p className="font-semibold break-words">{l.alt}</p>
            </div>
            <Review logo={l} a={a} />
            <Edit logo={l} a={a} />
          </li>
        ))}
      </ul>
      <h2>Нүүр хуудсанд · {approved.length}</h2>
      {!approved.length && <p>Батлагдсан лого алга. Нүүр хуудсанд түншийн хэсэг харагдахгүй.</p>}
      <ol className="grid gap-2" aria-label="Нийтэд харагдах дараалал">
        {approved.map((l, i) => (
          <li key={l.asset} className="border p-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-2xl font-black" aria-hidden>
                {i + 1}
              </span>
              <Preview logo={l} />
              <p className="font-semibold break-words">{l.alt}</p>
              <span className="flex gap-1">
                <button type="button" disabled={i === 0} aria-label={l.alt + ' · дээш'} onClick={() => move(l, 'up')}>
                  ↑
                </button>
                <button
                  type="button"
                  disabled={i === approved.length - 1}
                  aria-label={l.alt + ' · доош'}
                  onClick={() => move(l, 'down')}
                >
                  ↓
                </button>
              </span>
            </div>
            <Review logo={l} a={a} />
            <Edit logo={l} a={a} />
          </li>
        ))}
      </ol>
      {rejected.length > 0 && (
        <details>
          <summary>Татгалзсан · {rejected.length}</summary>
          <ul className="grid gap-2">
            {rejected.map((l) => (
              <li key={l.asset} className="border p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Preview logo={l} />
                  <p className="font-semibold break-words">{l.alt}</p>
                </div>
                <p>Шалтгаан · {l.reason}</p>
                <Review logo={l} a={a} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
