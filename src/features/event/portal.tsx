'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { DARKHAN, plans, skills, sizes, learner, display, stations, categoryLabels, type Operation } from '@/lib/darkhan';
import type { Desk } from '@/server/darkhan-view';
import { QrCode } from '@/features/ticket/ticket-card';
import { CameraScanner } from '@/features/checkin/camera-scanner';
import { Issue } from './invite';
import { McpTokens } from './mcp-tokens';
import { sound } from '@/components/motion/sound';
import { Identity, Places, Steps, TabIcon } from './visuals';
import { ScoreStrip } from './score-strip';
import { Upload } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const base = '/api/v2/events/' + DARKHAN + '/';
type Data<R extends Desk['role']> = Extract<Desk, { role: R }>;
const status = {
  submitted: 'Хүсэлтийг хүлээн авлаа',
  accepted: 'Оролцох эрх баталгаажсан',
  waitlist: 'Хүлээлгийн жагсаалтад орлоо',
  rejected: 'Хүсэлтийг зөвшөөрөөгүй',
  withdrawn: 'Хүсэлт цуцлагдсан',
};
const booth = (n: number) => `booth-${n}`;
const value = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const submit = (fn: (f: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  fn(new FormData(e.currentTarget));
};
function Options({ items }: { items: readonly string[] }) {
  return items.map((i) => <option key={i}>{i}</option>);
}
const tabs = {
  sponsor: { home: 'Түншийн мэдээ' },
  app: {
    home: 'Бүртгэл',
    team: 'Баг',
    project: 'Төсөл илгээх',
    booth: 'Үзэсгэлэн',
    stock: 'Тоног төхөөрөмж',
    updates: 'Юу авчрах вэ?',
    rules: 'Дүрэм',
  },
  org: {
    home: 'Ажлын жагсаалт',
    badges: 'Подволк, энгэрийн үнэмлэх',
    briefings: 'Түншийн мэдээ',
    review: 'Хүсэлт',
    schools: 'Сургууль',
    teams: 'Баг, ментор',
    stock: 'Тоног төхөөрөмж',
    judge: 'Шүүлт',
    logos: 'Түншүүд',
    mcp: 'AI холболт (MCP)',
  },
  admin: { briefings: 'Түншийн мэдээ', home: 'Хэрэглэгчийн эрх', results: 'Дүн нийтлэх' },
  mentor: { home: 'Миний багууд' },
  judge: { home: 'Миний үнэлгээ' },
  checkin: { home: 'Ирц бүртгэх' },
};
async function request(path: string, payload: unknown, method = 'PUT') {
  const file = payload instanceof File;
  const response = await fetch(path.startsWith('/') ? path : base + path, {
    method,
    headers: { 'content-type': file ? payload.type : 'application/json' },
    body: file ? payload : JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message?.mn ?? 'Үйлдэл амжилтгүй.');
  return result;
}
function useActions() {
  const [message, set] = useState('');
  const [busy, lock] = useState(false);
  const router = useRouter();
  async function run(job: () => Promise<string | void>, to?: string, cue: () => 'saved' | 'repeat' = () => 'saved') {
    if (busy) return;
    lock(true);
    set('');
    try {
      const text = await job();
      set(text || 'Хадгаллаа.');
      sound(cue());
      if (to) router.push(to);
      router.refresh();
    } catch (e) {
      sound('error');
      set(e instanceof Error ? e.message : 'Дахин оролдоно уу.');
    } finally {
      lock(false);
    }
  }
  const send = (path: string, data: unknown, method = 'PUT') =>
    run(async () => {
      await request(path, data, method);
    });
  const op = (data: Operation) => send('operations', data);
  return { run, send, op, message, busy, set };
}
type Actions = ReturnType<typeof useActions>;
export function Portal({ data: d, title, tab }: { data: Desk; title: string; tab?: string }) {
  const a = useActions();
  const router = useRouter();
  const menu: Record<string, string> =
    d.role === 'app' && !d.team
      ? { home: tabs.app.home, updates: tabs.app.updates, rules: tabs.app.rules }
      : tabs[d.role];
  const list: Record<string, string> = d.role === 'app' && !d.receipt ? menu : { ...menu, profile: 'Миний мэдээлэл' };
  const key = tab && Object.hasOwn(list, tab) ? tab : 'home';
  return (
    <div className="desk-grid" data-role={d.role} data-tab={key}>
      <aside>
        <Identity role={d.role === 'app' && d.coach ? 'mentor' : d.role} title={title} />
        <nav aria-label="Цэс" ref={nav => {
          const active = nav?.querySelector<HTMLElement>('[aria-current]');
          if (nav && active && nav.scrollWidth > nav.clientWidth) {
            nav.scrollLeft += active.getBoundingClientRect().left - nav.getBoundingClientRect().left - 12;
          }
        }} className="flex flex-wrap gap-1 font-semibold md:flex-col">
          {Object.entries(list).map(([id, label]) => (
            <a key={id} aria-current={id === key ? 'page' : undefined} href={'?role=' + d.role + '&tab=' + id}>
              <TabIcon id={id} />{label}
            </a>
          ))}
        </nav>
      </aside>
      <section className="desk-main min-w-0">
        <p className="desk-kicker eyebrow">{title}</p>
        <h1>{list[key]}</h1>
        {d.notice && <p className="notice">{d.notice}</p>}
        <div role="status" className="sticky top-1 z-10 bg-paper font-semibold empty:hidden">
          {a.busy ? 'Түр хүлээнэ үү…' : a.message}
        </div>
        <fieldset disabled={a.busy} className="min-w-0" key={key}>
          {'rounds' in d && d.rounds.length > 0 && (key === 'judge' || key === 'results' || d.role === 'judge') && (
            <label>
              Шүүлтийн үе
              <select
                value={d.round?.id}
                onChange={(e) => router.push('?role=' + d.role + '&tab=' + key + '&round=' + e.target.value)}
              >
                {d.rounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.stage === 'final' ? 'Финал' : 'EXPO'} · {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {key === 'profile' ? (
            <Badge d={d} a={a} />
          ) : d.role === 'sponsor' || (key === 'briefings' && (d.role === 'org' || d.role === 'admin')) ? (
            <Briefings d={d} a={a} />
          ) : (
            <>
              {d.role === 'app' && <Participant d={d} tab={key} a={a} />}
              {d.role === 'checkin' && <Checkin d={d} a={a} />}
              {d.role === 'mentor' && <Mentor d={d} a={a} />}
              {d.role === 'judge' && <Judge d={d} a={a} />}
              {d.role === 'org' && <Organizer d={d} tab={key} a={a} />}
              {d.role === 'admin' && <Admin d={d} tab={key} a={a} />}
            </>
          )}
        </fieldset>
      </section>
    </div>
  );
}

function ProfileFields({ size, discord }: { size?: string | null; discord?: string | null }) {
  return (
    <>
      <label>
        Подволкны хэмжээ
        <select name="size" defaultValue={size ?? ''}>
          <option value="">Алгасах</option>
          <Options items={sizes} />
        </select>
      </label>
      <label>
        Discord нэр (заавал биш)
        <input
          name="discord"
          autoComplete="off"
          defaultValue={discord ?? ''}
          pattern="[A-Za-z0-9_.]{2,32}"
          placeholder="Discord ашигладаггүй бол хоосон үлдээнэ үү"
        />
      </label>
      <p>Discord ашигладаггүй бол хоосон үлдээнэ үү. Нэрийг бусдад харуулахгүй.</p>
      <a className="link-underline" target="_blank" rel="noopener noreferrer" href="https://discord.gg/Eb2s3yFuVZ">
        Discord-д нэгдэх
      </a>
    </>
  );
}
function Badge({ d, a }: { d: Desk; a: Actions }) {
  return (
    <form
      onSubmit={submit((f) => {
        if (!value(f, 'size')) return a.set('Хэмжээ эсвэл “Шаардлагагүй” гэдгийг сонгоно уу.');
        a.op({
          action: 'badge',
          printName: value(f, 'name'),
          size: value(f, 'size') as (typeof sizes)[number],
          discord: value(f, 'discord') || undefined,
          sponsorEmail: d.role === 'sponsor' ? f.has('email') : undefined,
        });
      })}
    >
      <label>
        Энгэрийн үнэмлэх дээр хэвлэх нэр
        <input name="name" required defaultValue={d.badge?.printName} minLength={2} maxLength={80} />
      </label>
      <ProfileFields size={d.badge?.size} discord={d.badge?.discord} />
      {d.role === 'sponsor' && (
        <label>
          <input name="email" type="checkbox" defaultChecked={d.badge?.email} /> Түншийн мэдээг имэйлээр авахыг зөвшөөрч
          байна
        </label>
      )}
      <p>
        <button type="submit">Хадгалах</button>
      </p>
    </form>
  );
}
function Briefings({ d, a }: { d: Data<'sponsor' | 'org' | 'admin'>; a: Actions }) {
  return (
    <>
      {d.role !== 'sponsor' && (
        <form onSubmit={submit((f) => a.op({ action: 'briefing', body: value(f, 'body'), approved: true }))}>
          <label>
            Түншүүдэд зориулсан мэдээ
            <textarea name="body" maxLength={1000} required />
          </label>
          <label>
            <input type="checkbox" required /> Хувийн мэдээлэл ороогүй, нийтлэхийг зөвшөөрсөн. Имэйл сонгосон түншүүдэд
            хүргэнэ.
          </label>
          <button type="submit">Мэдээ нийтлэх</button>
        </form>
      )}
      {d.role === 'sponsor' && (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Эвентийн нийт тоо">
          {[
            ['Батлагдсан оролцогч', d.stats.admitted],
            ['Баг', d.stats.teams],
            ['Сургууль', d.stats.schools],
            ['EXPO лангуу', d.stats.booths],
          ].map(([k, v]) => (
            <div key={k} className="border p-3">
              <dt className="text-sm">{k}</dt>
              <dd className="font-display text-3xl font-black">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {d.role === 'sponsor' && <p>Зөвхөн нийт тоо. Хүүхдийн нэр, сургууль, холбоо барих мэдээлэл харуулахгүй.</p>}
      {!d.briefings.length && <p>Нийтэлсэн мэдээ алга.</p>}
      {d.briefings.map((b) => (
        <article key={b.id} className="whitespace-pre-line">
          {b.body}
        </article>
      ))}
    </>
  );
}
function Apply({ form, a }: { form: NonNullable<Data<'app'>['form']>; a: Actions }) {
  const [step, go] = useState(0);
  const [answers, save] = useState<Record<string, string>>({});

  const move = (n: number) => {
    a.set('');
    sound(n > step ? 'next' : 'back');
    go(n);
    requestAnimationFrame(() => document.getElementById('apply-step')?.focus());
  };
  const labels = ['Үндсэн мэдээлэл', 'Ур чадвар ба миний танилцуулга', 'Багийн сонголт', 'Нягтлах'];
  const { age, discord, ...profile } = answers;
  return (
    <>
      <Steps step={step} labels={labels} />
      <form
        className="desk-entry"
        key={step}
        onSubmit={submit((f) => {
          if (step === 3) {
            if (learner.safeParse(profile).success)
              void a.send('application', {
                answers: profile,
                discord,
                adult: age === '18 ба түүнээс дээш',
                acceptedPolicy: true,
                revision: form.revision,
              });
            else a.set('Мэдээллээ дахин шалгана уу.');
            return;
          }
          if (step === 0 && value(f, 'age') !== '18 хүрээгүй') {
            a.set(
              'Builder-ээр зөвхөн 18 нас хүрээгүй ерөнхий боловсролын сургуулийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.',
            );
            return;
          }
          if (
            step === 0 &&
            (!display.safeParse(value(f, 'name')).success || !display.safeParse(value(f, 'school')).success)
          ) {
            a.set('Нэр, сургуульдаа холбоо барих мэдээлэл оруулахгүйгээр 2–80 тэмдэгт бичнэ үү.');
            return;
          }
          if (step === 1 && value(f, 'intro').length < 10) {
            a.set('Танилцуулгаа 10-аас доошгүй тэмдэгтээр бичнэ үү.');
            return;
          }
          move(step + 1);
        })}
        onChange={(e) => {
          const el: EventTarget = e.target;
          if (
            !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) ||
            el.name === 'policy'
          )
            return;
          save((prev) => {
            const next = { ...prev, [el.name]: el.value };
            if (!el.value) delete next[el.name];
            return next;
          });
        }}
      >
        {step === 0 && (
          <>
            <label>
              Нэр
              <input
                name="name"
                autoComplete="given-name"
                defaultValue={answers.name}
                minLength={2}
                maxLength={80}
                required
              />
            </label>
            {form.schools.length ? (
              <label>
                Сургууль
                <select name="school" defaultValue={answers.school ?? ''} required>
                  <option value="">Батлагдсан жагсаалтаас сонгоно уу</option>
                  <Options items={form.schools} />
                </select>
              </label>
            ) : (
              <label>
                Сургууль
                <input name="school" defaultValue={answers.school} minLength={2} maxLength={80} required />
              </label>
            )}
            <p>
              Darkhan-Uul аймгийн ерөнхий боловсролын сургуулийн 18 нас хүрээгүй сурагч оролцоно. Нэг сургуулиас хамгийн
              ихдээ 8 сурагчийн эрх батлагдана; дараагийнх нь хүлээлгийн жагсаалтад орно.
            </p>
            <label>
              Нас
              <select name="age" defaultValue={age} required>
                <option value="">Сонгоно уу</option>
                <Options items={['18 хүрээгүй', '18 ба түүнээс дээш']} />
              </select>
            </label>
            <ProfileFields size={answers.size} discord={discord} />
          </>
        )}
        {step === 1 && (
          <>
            <label>
              Миний ур чадвар
              <select name="skill" defaultValue={answers.skill} required>
                <option value="">Сонгоно уу</option>
                <Options items={skills} />
              </select>
            </label>
            <label>
              Өөрийн товч танилцуулга
              <textarea
                required
                minLength={10}
                maxLength={300}
                name="intro"
                defaultValue={answers.intro}
                placeholder="Та юу бүтээх сонирхолтой вэ?"
              />
            </label>
            <p>10–300 тэмдэгт. Утас, цахим хаяг бүү бичээрэй. Танилцуулгыг зөвхөн зохион байгуулагч хянана.</p>
          </>
        )}
        {step === 2 && (
          <label>
            Багаа хэрхэн бүрдүүлэх вэ?
            <select required name="plan" defaultValue={answers.plan}>
              <option value="">Сонгоно уу</option>
              <Options items={plans} />
            </select>
          </label>
        )}
        {step === 3 && (
          <>
            <p>
              {answers.name} · {answers.school} · {age} · {answers.size}
            </p>
            <strong>
              {answers.skill} · {answers.plan}
            </strong>
            <p>{answers.intro}</p>
            <p className="notice">
              18 хүрээгүй оролцогчийн асран хамгаалагчийн бичгээр өгсөн зөвшөөрлийг сургуулиар дамжуулан шалгана.
            </p>
            <p className="whitespace-pre-line">{form.policy}</p>
            {form.policies.map((p) => (
              <details key={p.kind}>
                <summary>{p.titleMn}</summary>
                {p.bodyMn}
              </details>
            ))}
            <label>
              <input type="checkbox" required name="policy" onChange={(e) => e.stopPropagation()} /> Дүрэм, нууцлалын
              нөхцөлтэй танилцаж зөвшөөрлөө.
            </label>
          </>
        )}
        {step > 0 && (
          <button type="button" onClick={() => move(step - 1)}>
            Буцах
          </button>
        )}
        <button type="submit">{step === 3 ? 'Хүсэлт илгээх' : 'Дараах'}</button>
      </form>
    </>
  );
}
function Intake({ d, a }: { d: Data<'app'>; a: Actions }) {
  const selected = d.coach || !!d.interest || d.invited;
  const interest = d.interest;
  const form = d.form;
  return (
    <>
      {!interest && !d.invited && (
        <nav className="flex flex-wrap gap-1 font-bold">
          <a href="?apply=builder" aria-current={!selected ? 'page' : undefined}>
            Builder · Оролцогч
          </a>
          <a href="?apply=mentor" aria-current={selected ? 'page' : undefined}>
            Mentor · Ментор
          </a>
        </nav>
      )}
      {interest?.full ? (
        <p className="notice">Менторын 20 байр дүүрсэн. Дахин илгээх шаардлагагүй.</p>
      ) : interest && !d.invited ? (
        <p className="notice">
          Менторын хүсэлтийг хүлээн авлаа. Эрх нээгдээгүй. Урилга баталгаажсаны дараа хоёр алхамт баталгаажуулалттай
          нэвтэрнэ үү.
        </p>
      ) : !form ? (
        <p className="notice">Бүртгэл одоогоор хаалттай.</p>
      ) : !selected ? (
        <Apply form={form} a={a} />
      ) : (
        <>
          <h2>Менторын хүсэлт</h2>
          <p>Менторын 20 байр оролцогчдын суудлаас тусдаа. Урьдчилан зөвшөөрсөн, баталгаажсан дансанд эрх нээгдэнэ.</p>
          <form
            onSubmit={submit((f) =>
              a.run(async () => {
                if (!f.has('expertise')) throw new Error('Ур чадвараа сонгоно уу.');
                await request('operations', {
                  action: 'coach',
                  revision: form.revision,
                  adult: true,
                  acceptedPolicy: true,
                  printName: value(f, 'name'),
                  expertise: f.getAll('expertise'),
                  bio: value(f, 'bio'),
                  size: value(f, 'size') || undefined,
                  discord: value(f, 'discord') || undefined,
                });
                window.location.replace(d.afterApplication);
              }),
            )}
          >
            <label>
              Энгэрийн үнэмлэх дээр хэвлэх нэр
              <input name="name" required defaultValue={d.badge?.printName} />
            </label>
            <fieldset className="desk-expertise">
              <legend>Зөвлөх ур чадвар</legend>
              {skills.map((s) => (
                <label key={s}>
                  <input type="checkbox" name="expertise" value={s} defaultChecked={interest?.expertise.includes(s)} />{' '}
                  {s}
                </label>
              ))}
            </fieldset>
            <label>
              Миний туршлага, багт хэрхэн туслах вэ?
              <textarea name="bio" minLength={10} maxLength={500} defaultValue={interest?.bio} required />
            </label>
            <ProfileFields size={d.badge?.size} discord={d.badge?.discord} />
            <p>{form.policy}</p>
            {form.policies.map((p) => (
              <details key={p.kind}>
                <summary>{p.titleMn}</summary>
                {p.bodyMn}
              </details>
            ))}
            <label>
              <input required type="checkbox" name="adult" /> Би 18 нас хүрсэн, дүрэм болон нууцлалын нөхцөлийг зөвшөөрч
              байна
            </label>
            <button type="submit">Менторын хүсэлт илгээх</button>
          </form>
        </>
      )}
    </>
  );
}
function Participant({ d, tab, a }: { d: Data<'app'>; tab: string; a: Actions }) {
  const [q, search] = useState('');
  const team = d.team,
    mine = team?.mine,
    project = mine?.project;
  if (tab === 'updates')
    return (
      <>
        <p>Зөөврийн компьютер, цэнэглэгч, усны саваа авчраарай. Биед эвтэйхэн хувцас өмсөөрэй.</p>
        {!d.notice && <p>Одоогоор шинэ мэдээ алга.</p>}
        <article className="notice">
          <h3>Дархан · 3 сарын 13</h3>
          <p>Төлөвлөсөн өдөр · Улаанбаатарын цагаар</p>
          <p>Арга хэмжээ ойртоход цаг агаарын төлөв гарна.</p>
          <a
            className="link-underline"
            href="https://darkhan-uul.weather.gov.mn/forecast/mn"
            target="_blank"
            rel="noopener noreferrer"
          >
            Дархан-Уулын цаг агаар
          </a>
        </article>
      </>
    );
  if (tab === 'rules')
    return (
      <>
        <h2>Товч удирдамж</h2>
        <ul>
          <li>18 нас хүрээгүй, ерөнхий боловсролын сургуулийн сурагч. Нэг сургуулиас хамгийн ихдээ 8 сурагч.</li>
          <li>1–4 хүнтэй баг, нийт 40 хүртэл баг. Нэг сурагч нэг идэвхтэй багт, нэг төсөл илгээнэ.</li>
          <li>Гурван чиглэл: {Object.values(categoryLabels).join(', ')}.</li>
          <li>Лангуу бүрт EXPO үнэлгээ, дараа нь чиглэл бүрээс 2 хүртэлх финалч тайзан дээр 5 минут илтгэж, 3 минут асуултад хариулна.</li>
        </ul>
        <p>1–4 хүнтэй баг бүрдүүлнэ. Үндсэн ажлаа арга хэмжээний үеэр хийнэ.</p>
        <p>
          Төслөө хугацаанд нь илгээж, авсан дугаартай лангуундаа танилцуулна. Шүүгчид зарласан шалгуурын дагуу бие даан
          үнэлнэ.
        </p>
        {d.policies.map((p) => (
          <details key={p.kind}>
            <summary>
              {p.titleMn} · {p.version}
            </summary>
            {p.bodyMn}
          </details>
        ))}
        <p>AI ашиглаж болно. AI болон өмнө бэлтгэсэн материалаа төсөлдөө тодорхой дурдана уу.</p>
        <p>
          Бие биеэ хүндэлж, дарамт шахалт гаргахгүй. Тамхи, вэйп хэрэглэхгүй. Тоног төхөөрөмжийг зөвхөн ажилтны хяналтад
          ашиглана.
        </p>
      </>
    );
  if (tab === 'home')
    return d.receipt ? (
      <>
        <h2>
          № {d.receipt.queue} · {status[d.receipt.status]}
        </h2>
        {d.receipt.status === 'submitted' && (
          <p>
            Шалгалтын дараа оролцох эрх баталгаажна. 18 хүрээгүй бол сургуулийн хариуцсан багшид асран хамгаалагчийн
            бичгээр өгсөн зөвшөөрлөө өгнө үү.
          </p>
        )}
        {team && (
          <>
            <a className="btn btn-primary" href="?role=app&tab=team">
              Багийн хэсэг
            </a>
            <h2>Нэвтрэх тасалбар</h2>
            {team.ticket ? (
              <>
                <QrCode value={team.ticket.token} />
                <code>{team.ticket.token}</code>
                {team.ticket.checkedOutAt ? (
                  <p>Гарсан нь бүртгэгдсэн</p>
                ) : (
                  team.ticket.checkedInAt && <p>Ирц бүртгэгдсэн</p>
                )}
              </>
            ) : (
              <button onClick={() => a.send('ticket', {}, 'POST')}>QR код авах</button>
            )}
          </>
        )}
      </>
    ) : (
      <Intake d={d} a={a} />
    );
  if (!team) return null;
  if (tab === 'team' && !team.mine)
    return (
      <>
        {team.invites?.map((i) => (
          <article key={i.id}>
            <strong>{i.name} · Урилга</strong>{' '}
            <button
              className="primary"
              onClick={() => a.send('team-invitations', { invitationId: i.id, accept: true })}
            >
              Нэгдэх
            </button>
            <button onClick={() => a.send('team-invitations', { invitationId: i.id, accept: false })}>Татгалзах</button>
          </article>
        ))}
        <details>
          <summary>Шинэ баг үүсгэх · 1–4 хүн</summary>
          <p>Нийт 40 багийн хязгаартай. Хязгаарт хүрсэн бол нээлттэй багт нэгдэх хүсэлт илгээнэ үү.</p>
          <form
            onSubmit={submit((f) => {
              const name = value(f, 'name');
              if (!display.safeParse(name).success) return a.set('Холбоо барих мэдээлэлгүй богино нэр сонгоно уу.');
              a.send('teams', { name, recruiting: f.has('open'), skill: value(f, 'skill') || undefined }, 'POST');
            })}
          >
            <label>
              Багийн нэр
              <input name="name" minLength={2} maxLength={80} required />
            </label>
            <label>
              Хайж буй ур чадвар
              <select name="skill">
                <option value="">Хамаарахгүй</option>
                <Options items={skills} />
              </select>
            </label>
            <label>
              <input name="open" type="checkbox" /> Багаа хайлтад харуулж, хүсэлт авах
            </label>
            <button type="submit">Баг үүсгэх</button>
          </form>
        </details>
        <label>
          Баг хайх
          <input type="search" onChange={(e) => search(e.target.value)} />
        </label>
        <p className="text-muted">Ур чадвар, сул орон тоогоор эрэмбэлэв.</p>
        {!!team.teams?.length && !team.teams.some(t => t.name.toLowerCase().includes(q.toLowerCase())) && (
          <p className="notice">Ийм нэртэй баг олдсонгүй. Нэрийн эхний үсгээр хайгаарай.</p>
        )}
        {!team.teams?.length && <p>Нээлттэй баг алга.</p>}
        {team.teams
          ?.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
          .map((i) => (
            <article key={i.id} className="desk-team">
              <div>
                <h3>{i.name}</h3>
                {i.skill || 'Бүх ур чадвар'} {i.match && <strong>✓ Тохирно</strong>}
              </div>
              <Places left={i.left} />
              <button disabled={i.requested} onClick={() => a.op({ action: 'request', teamId: i.id })}>
                {i.requested ? 'Хүсэлт илгээсэн' : 'Нэгдэх хүсэлт'}
              </button>
            </article>
          ))}
      </>
    );
  if (!mine)
    return (
      <a className="btn btn-dark" href="?role=app&tab=team">
        Эхлээд баг бүрдүүлэх
      </a>
    );
  if (tab === 'team')
    return (
      <>
        <h2>{mine.name}</h2>
        <p>Гишүүд · {mine.members.map((v) => '№ ' + v.queue).join(', ')}</p>
        {mine.mentor && <p>Ментор · {mine.mentor}</p>}
        {mine.requests.map((r) => (
          <article key={r.id}>
            № {r.queue} <button onClick={() => a.op({ action: 'respond', id: r.id, accept: true })}>Урих</button>
            <button onClick={() => a.op({ action: 'respond', id: r.id, accept: false })}>Татгалзах</button>
          </article>
        ))}
      </>
    );
  if (tab === 'stock')
    return d.build ? (
      mine.stock.map((i) => (
        <article key={i.kind}>
          <h3>{stations[i.kind]}</h3>
          <p>Үлдэгдэл · {i.left}</p>
          <button disabled={i.mine || !i.left} onClick={() => a.op({ action: 'claim', kind: i.kind })}>
            {i.mine ? 'Баг захиалсан' : i.left ? 'Багтаа захиалах' : 'Дууссан'}
          </button>
        </article>
      ))
    ) : (
      <p className="notice">Бүтээх үеэр нээгдэнэ.</p>
    );
  if (tab === 'booth')
    return project?.booth ? (
      <article className="notice">
        <p>{mine.name}</p>
        <strong className="font-display text-[clamp(2rem,10vw,6rem)] leading-none">{booth(project.booth)}</strong>
        <h2>{project.title}</h2>
      </article>
    ) : (
      <p>Төсөл илгээсний дараа дугаар гарна.</p>
    );
  if (!d.submit) return <p className="notice">Төсөл хүлээн авах цонх хаалттай.</p>;
  return (
    <form
      onSubmit={submit((f) => {
        const title = value(f, 'title'),
          summary = value(f, 'summary');
        if (!display.safeParse(title).success || /@|(?:\d[ -]*){8}/.test(summary))
          return a.set('Нэр, тайлбарт холбоо барих мэдээлэл бүү бичээрэй.');
        a.run(async () => {
          const category = value(f, 'category');
          if (!(category in categoryLabels)) throw new Error('Төслийн чиглэлээ сонгоно уу.');
          const draft = await request('project', { title, summary, category, expectedRevision: project?.revision ?? 0 });
          await request('submissions', { expectedRevision: draft.item.revision }, 'POST');
        }, '?role=app&tab=booth');
      })}
    >
      <label>
        Төслийн нэр
        <input required name="title" defaultValue={project?.title} minLength={2} maxLength={80} />
      </label>
      <label>
        Чиглэл
        <select required name="category" defaultValue={project?.category ?? ''}>
          <option value="">Сонгоно уу</option>
          {Object.entries(categoryLabels).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Төслийн тайлбар, үр дүн, AI ба өмнөх материалын хэрэглээ
        <textarea required name="summary" defaultValue={project?.summary} maxLength={4000} />
      </label>
      <p>
        Нэг баг нэг төсөл илгээнэ. Өмнө бэлтгэсэн санаа, судалгаа болон AI-н хэрэглээг тайлбартаа тодорхой бичнэ үү.
        Шүүгч томилогдсоны дараа өөрчлөх боломжгүй.
      </p>
      <button type="submit">
        <Upload className="inline size-5" /> Төсөл илгээх
      </button>
    </form>
  );
}
function Checkin({ d, a }: { d: Data<'checkin'>; a: Actions }) {
  const [direction, turn] = useState<'in' | 'out'>('in');
  const scan = (token: string) => {
    let repeated = false;
    return a.run(async () => {
      const res = await request('check-in', { token: token.toUpperCase(), direction }, 'POST');
      repeated = !res.changed;
      if (direction === 'out') return res.changed ? 'Гарсныг бүртгэлээ.' : 'Гарсныг өмнө бүртгэсэн.';
      return res.changed ? 'Ирц бүртгэлээ.' : 'Ирц өмнө бүртгэгдсэн.';
    }, undefined, () => repeated ? 'repeat' : 'saved');
  };
  return d.live ? (
    <>
      <div role="radiogroup" aria-label="Бүртгэлийн төрөл" className="flex flex-wrap gap-2">
        {(['in', 'out'] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={direction === v} className={direction === v ? 'primary' : undefined} onClick={() => turn(v)}>
            {v === 'in' ? 'Ирэх' : 'Гарах'}
          </button>
        ))}
      </div>
      {direction === 'out' && (
        <p className="notice">18 нас хүрээгүй оролцогчийг баталсан журмын дагуу хүлээлгэн өгсний дараа гарсныг бүртгэнэ.</p>
      )}
      <CameraScanner onCode={scan} />
      <form onSubmit={submit((f) => scan(value(f, 'token')))}>
        <label>
          Тасалбарын код
          <input required autoComplete="off" name="token" placeholder="HTD-XXXX-XXXX-XXXX" />
        </label>
        <button type="submit">Бүртгэх</button>
      </form>
    </>
  ) : (
    <p>Ирц авах үе эхлээгүй.</p>
  );
}
function Mentor({ d, a }: { d: Data<'mentor'>; a: Actions }) {
  return (
    <>
      {!d.teams.length && <p>Одоогоор баг хуваарилаагүй.</p>}
      {d.teams.map((t) => (
        <form key={t.id} onSubmit={submit((f) => a.op({ action: 'note', teamId: t.id, note: value(f, 'note') }))}>
          <h2>
            {t.name} {t.booth && booth(t.booth)}
          </h2>
          {t.skill}
          <label>
            Зохион байгуулагчид харагдах тэмдэглэл
            <textarea name="note" maxLength={500} defaultValue={t.note} />
          </label>
          <button type="submit">Хадгалах</button>
        </form>
      ))}
      <details>
        <summary>Миний мэргэшил</summary>
        <form onSubmit={submit((f) => a.send('mentors', { bio: value(f, 'bio'), expertise: f.getAll('skills') }))}>
          <label>
            Товч танилцуулга
            <input name="bio" required defaultValue={d.profile?.bio} />
          </label>
          {skills.map((s) => (
            <label key={s}>
              <input type="checkbox" name="skills" value={s} defaultChecked={d.profile?.expertise.includes(s)} /> {s}
            </label>
          ))}
          <button type="submit">Хадгалах</button>
        </form>
      </details>
    </>
  );
}
function Judge({ d, a }: { d: Data<'judge'>; a: Actions }) {
  const [q, search] = useState('');
  const matches = d.work.filter(w => [w.team, w.submission?.title, w.booth && booth(w.booth)].join(' ').toLowerCase().includes(q.trim()));
  return (
    <>
      <p>
        {d.work.length
          ? 'Үнэлэх төсөл · ' + d.work.filter((w) => !w.lockedAt && !w.recusal).length
          : 'Танд төсөл хуваарилаагүй.'}
      </p>
      <label>
        Баг, төсөл эсвэл лангууны дугаар
        <input type="search" onChange={(e) => search(e.target.value.toLowerCase())} />
      </label>

      {!!d.work.length && !matches.length && (
        <p className="notice">Тохирох төсөл олдсонгүй.</p>
      )}
      {matches.map((w) => (
          <article key={w.assignmentId}>
            <h2>
              {w.booth && booth(w.booth)} · {w.team}
            </h2>
            {!w.submission ? (
              <p>Татгалзсан</p>
            ) : (
              <>
                <h3>{w.submission.title}</h3>
                <p className="whitespace-pre-wrap">{w.submission.summary}</p>
                {w.lockedAt ? (
                  <p>Үнэлгээ баталгаажсан</p>
                ) : w.state !== 'open' ? (
                  <p>Шүүлт хаалттай</p>
                ) : (
                  <>
                    <details>
                      <summary>Ашиг сонирхлын зөрчил мэдэгдэх</summary>
                      <form
                        onSubmit={submit((f) =>
                          a.send('conflicts', { assignmentId: w.assignmentId, reason: value(f, 'reason') }, 'POST'),
                        )}
                      >
                        <label>
                          Шалтгаан
                          <input name="reason" required />
                        </label>
                        <button type="submit">Шүүхээс татгалзах</button>
                      </form>
                    </details>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        const finalize = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'final';
                        const values = Object.fromEntries(
                          w.criteria
                            .filter((c) => value(f, 'score-' + c.key) !== '')
                            .map((c) => [c.key, Number(value(f, 'score-' + c.key))]),
                        );
                        if (finalize && (Object.keys(values).length !== w.criteria.length || !f.has('confirm')))
                          return a.set('Бүх оноог оруулж, ашиг сонирхлын зөрчилгүйгээ батална уу.');
                        a.send('judge-work', {
                          assignmentId: w.assignmentId,
                          values,
                          note: value(f, 'note'),
                          finalize,
                        });
                      }}
                    >
                      <ScoreStrip criteria={w.criteria} values={w.values} />
                      <label>
                        Санал (заавал биш)
                        <textarea name="note" defaultValue={w.note ?? ''} />
                      </label>
                      <label>
                        <input type="checkbox" name="confirm" /> Ашиг сонирхлын зөрчилгүй
                      </label>
                      <button type="submit" className="secondary">
                        Ноорог хадгалах
                      </button>
                      <button type="submit" value="final">
                        Үнэлгээ батлах
                      </button>
                    </form>
                  </>
                )}
              </>
            )}
          </article>
        ))}
    </>
  );
}
function Organizer({ d, a, tab }: { d: Data<'org'>; a: Actions; tab: string }) {
  const [q, search] = useState('');
  if (tab === 'badges')
    return (
      <>
        <h2>Подволк · {d.badges.length} хүн</h2>
        <p>{sizes.map((s) => s + ' · ' + d.badges.filter((b) => b.size === s).length).join(' / ')}</p>
        <p>Хэмжээ дутуу · {d.badges.filter((b) => !b.size).length}</p>
        <h2>Энгэрийн үнэмлэх</h2>
        {d.badges.map((b, i) => (
          <article key={i}>
            <strong>{b.name}</strong> · {b.roles.join(', ')} · {b.size ?? '—'}
          </article>
        ))}
      </>
    );
  if (tab === 'review')
    return (
      <>
        <label>
          Хүсэлтийн дугаар, нэр, сургууль
          <input type="search" onChange={(e) => search(e.target.value.toLowerCase())} />
        </label>
        {d.mentorApplicants.length > 0 && (
          <details>
            <summary>Ментор · {d.mentorApplicants.filter((m) => m.seat).length}/20</summary>
            {d.mentorApplicants.map((m, i) => (
              <article key={i}>
                {m.name} · {m.seat ? '№ ' + m.seat : m.full ? 'Дүүрсэн' : 'Эрх хүлээж байна'}
                <p>{m.skills.join(', ')}</p>
                {m.bio}
              </article>
            ))}
          </details>
        )}
        {d.applications
          .filter((r) => [r.queue, r.answers.name, r.answers.school].join(' ').toLowerCase().includes(q))
          .map((r) => (
            <details key={r.id}>
              <summary>
                № {r.queue} · {r.answers.name} · {status[r.status]}
              </summary>
              <p>
                {r.answers.school} · {r.answers.plan} · {r.answers.skill}
              </p>
              <p>{r.answers.intro}</p>
              {r.adult && (
                <p className="notice">
                  18 нас хүрсэн гэж бөглөсөн. Builder-ээр батлах боломжгүй; менторын хүсэлт гаргахыг зөвлөнө.
                </p>
              )}
              {!r.adult && r.status !== 'accepted' && r.status !== 'withdrawn' && (
                <form
                  onSubmit={submit(() => a.send('applications', { userId: r.id, status: 'accepted', verified: true }))}
                >
                  <label>
                    <input required type="checkbox" /> 18 нас хүрээгүй ЕБС-ийн сурагч мөн, асран хамгаалагчийн бичгээр
                    өгсөн зөвшөөрөл болон оролцох эрхийг сургуулиар дамжуулж шалгасан
                  </label>
                  <button type="submit">Оролцох эрх батлах</button>
                </form>
              )}
              {r.status !== 'rejected' && r.status !== 'withdrawn' && (
                <button
                  onClick={() => {
                    if (confirm('Оролцох эрхийг цуцлах уу?'))
                      a.send('applications', { userId: r.id, status: 'rejected' });
                  }}
                >
                  Татгалзах, эрх цуцлах
                </button>
              )}
            </details>
          ))}
      </>
    );
  if (tab === 'mcp')
    return (
      <>
        <p>
          AI туслахаас зөвхөн нийт тоо, ажлын явцыг уншина. Хүүхдийн нэр, холбоо барих мэдээлэл, асран хамгаалагчийн
          маягт, төслийн агуулга дамжихгүй. Дэлгэрэнгүй: <Link className="link-underline" href="/tutorials/mcp">заавар</Link>.
        </p>
        <McpTokens />
      </>
    );
  if (tab === 'schools')
    return (
      <>
        <p>
          Зөвхөн баталгаажсан ерөнхий боловсролын сургуулиас бүртгүүлнэ. Нэг сургуулиас {d.limits.schools} хүртэл сурагчийн
          эрх батлагдана. 150 суудалд дор хаяж 19 сургууль шаардлагатай.
        </p>
        <form onSubmit={submit((f) => a.op({ action: 'school', name: value(f, 'name') }))}>
          <label>
            Сургуулийн албан ёсны нэр
            <input required name="name" minLength={2} maxLength={80} />
          </label>
          <button type="submit">Жагсаалтад нэмэх</button>
        </form>
        <h2>Баталгаажсан сургууль · {d.schools.length}</h2>
        {!d.schools.length && <p className="notice">Жагсаалт хоосон. Хоосон үед бүртгэл нээгдэхгүй.</p>}
        <table className="w-full text-left">
          <thead>
            <tr>
              <th scope="col">Сургууль</th>
              <th scope="col">Батлагдсан</th>
              <th scope="col">Хүлээгдэж буй</th>
              <th scope="col">
                <span className="sr-only">Үйлдэл</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {d.schools.map((x) => (
              <tr key={x.key}>
                <td>{x.name}</td>
                <td>
                  {x.accepted}/{d.limits.schools}
                </td>
                <td>{x.waiting}</td>
                <td>
                  <button
                    type="button"
                    disabled={x.accepted + x.waiting > 0}
                    onClick={() => confirm(x.name + ' хасах уу?') && a.op({ action: 'unschool', key: x.key })}
                  >
                    Хасах
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  if (tab === 'teams')
    return (
      <>
        <p>
          Баг · {d.roster.length}/{d.limits.teams} · Ментор бүр хамгийн ихдээ {d.limits.mentorTeams} баг · Менторгүй ·{' '}
          {d.roster.filter((t) => !t.mentor).length}
        </p>
        {d.roster.map((t) => (
          <form
            key={t.id}
            onSubmit={submit((f) => a.op({ action: 'mentor', teamId: t.id, mentorId: value(f, 'mentor') || null }))}
          >
            <h2>
              {t.booth && booth(t.booth)} {t.name} · {t.title}
            </h2>
            <p>
              {t.category ? categoryLabels[t.category] + ' · ' : ''}
              {t.skill} {t.note}
            </p>
            <label>
              Ментор
              <select name="mentor" defaultValue={t.mentor ?? ''}>
                <option value="">Хуваарилаагүй</option>
                {d.mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {d.roster.filter((x) => x.mentor === m.id).length}/{d.limits.mentorTeams}{' '}
                    {m.id === t.suggestion ? '· санал болгох' : ''}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">Хуваарилах</button>
          </form>
        ))}
        {!d.roster.length && <p>Баг бүртгэгдээгүй.</p>}
      </>
    );
  if (tab === 'stock')
    return d.stock.map((i) => (
      <form
        key={i.kind}
        onSubmit={submit((f) => a.op({ action: 'stock', kind: i.kind, total: Number(f.get('total')) }))}
      >
        <label>
          {stations[i.kind]} · Нийт
          <input name="total" type="number" min={i.total - i.left} max={150} defaultValue={i.total} required />
        </label>
        <p>
          Үлдэгдэл {i.left} ·{' '}
          {d.roster
            .filter((t) => t.claims.includes(i.kind))
            .map((t) => t.name)
            .join(', ')}
        </p>
        <button type="submit">Хадгалах</button>
      </form>
    ));
  if (tab === 'logos')
    return (
      <>
        <form
          onSubmit={submit((f) =>
            a.run(async () => {
              const file = f.get('image') as File;
              const res = await fetch('/api/v2/logos/new', {
                method: 'POST',
                body: file,
                headers: { 'content-type': file.type, 'x-logo-alt': encodeURIComponent(value(f, 'alt')) },
              });
              if (!res.ok) throw new Error((await res.json()).message.mn);
              return 'Зураг орлоо. Нийтлэхийн өмнө доор шалгана уу.';
            }),
          )}
        >
          <label>
            Лого · PNG, 512 КБ хүртэл, 1024 × 1024 хүртэл
            <input type="file" name="image" required accept="image/png" />
          </label>
          <label>
            Түншийн нэр
            <input name="alt" required />
          </label>
          <button type="submit">Зураг нэмэх</button>
        </form>
        {d.logos.map((s) => (
          <form
            key={s.asset}
            onSubmit={submit((f) =>
              a.op({
                ...s,
                approved: f.has('approved'),
                alt: value(f, 'alt'),
                link: value(f, 'link'),
                position: Number(f.get('position')),
              }),
            )}
          >
            <Image unoptimized width={120} height={80} src={'/api/v2/logos/' + s.asset} alt={s.alt} />
            <label>
              Тайлбар
              <input name="alt" required defaultValue={s.alt} />
            </label>
            <label>
              Холбоос
              <input type="url" name="link" placeholder="https://" defaultValue={s.link} />
            </label>
            <label>
              Дараалал
              <input type="number" min={0} max={99} name="position" defaultValue={s.position} />
            </label>
            <label>
              <input type="checkbox" name="approved" defaultChecked={s.approved} /> Зөвшөөрөлтэй, нүүр хуудсанд нийтлэх
            </label>
            <button type="submit">Хадгалах</button>
          </form>
        ))}
      </>
    );
  if (tab === 'judge')
    return (
      <>
        <details open={!d.round}>
          <summary>Шүүлтийн үе үүсгэх</summary>
          <form
            onSubmit={submit((f) =>
              a.send(
                'rounds',
                {
                  name: value(f, 'name'),
                  stage: value(f, 'stage') === 'final' ? 'final' : 'expo',
                  minimumJudges: Number(f.get('minimumJudges')),
                  criteria: [0, 1, 2, 3, 4].map((i) => ({
                    key: 'c' + i,
                    label: value(f, 'label' + i),
                    weight: Number(f.get('weight' + i)),
                  })),
                },
                'POST',
              ),
            )}
          >
            <label>
              Нэр
              <input required name="name" />
            </label>
            <label>
              Шат
              <select name="stage" defaultValue="expo">
                <option value="expo">EXPO · лангуугаар үнэлэх</option>
                <option value="final">Финал · чиглэл бүрээс 2 хүртэл баг, 5 мин илтгэл + 3 мин асуулт</option>
              </select>
            </label>
            <label>
              Төсөл бүрд шаардах үнэлгээ · 5 шүүгчээс
              <select name="minimumJudges" defaultValue="3">
                {[3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <p>
              Төсөл бүрт дор хаяж 3 хараат бус хүчинтэй үнэлгээ · Баталсан жин 20/25/15/25/15, нийт 100 оноо · Ашиг
              сонирхлын зөрчилтэй үнэлгээ тооцогдохгүй.
            </p>
            {['Асуудал', 'Шийдэл', 'Шинэлэг байдал', 'Хэрэгжилт', 'Танилцуулга'].map((name, i) => (
              <div className="grid grid-cols-[1fr_6rem] gap-2" key={i}>
                <label>
                  Шалгуур
                  <input required name={'label' + i} defaultValue={name} />
                </label>
                <label>
                  Жин %
                  <input
                    type="number"
                    readOnly
                    required
                    name={'weight' + i}
                    value={[20, 25, 15, 25, 15][i]}
                  />
                </label>
              </div>
            ))}
            <button type="submit">Үүсгэх</button>
          </form>
        </details>
        {d.round?.state === 'draft' && (
          <button onClick={() => a.send('rounds', { roundId: d.round.id, state: 'open' })}>Шүүлт нээх</button>
        )}
        {d.round &&
          d.roster
            .filter((t) => t.submission)
            .map((t) => (
              <form
                key={t.id}
                onSubmit={submit((f) =>
                  a.send(
                    'assignments',
                    { roundId: d.round.id, judgeId: value(f, 'judge'), submissionId: t.submission },
                    'POST',
                  ),
                )}
              >
                <h3>
                  {t.booth && booth(t.booth)} {t.name} · {t.title}
                </h3>
                {d.assignments
                  .filter((j) => j.projectId === t.project)
                  .map((j) => (
                    <p key={j.id}>
                      {d.judges.find((x) => x.id === j.judgeId)?.name} ·{' '}
                      {j.recused ? 'Татгалзсан' : j.lockedAt ? 'Дууссан' : 'Хүлээгдэж байна'}
                    </p>
                  ))}
                {d.round.state !== 'published' && (
                  <>
                    <label>
                      Шүүгч
                      <select name="judge" required>
                        <option value="">Сонгох</option>
                        {d.judges.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="submit">Томилох</button>
                  </>
                )}
              </form>
            ))}
      </>
    );
  const accepted = d.applications.filter((r) => r.status === 'accepted').length;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Батлагдсан', accepted + '/' + d.limits.seats],
          ['Хянах хүсэлт', d.applications.filter((r) => r.status === 'submitted').length],
          ['Хүлээлэг', d.applications.filter((r) => r.status === 'waitlist').length],
          ['Баг', d.roster.length + '/' + d.limits.teams],
          ['Ментор', d.mentors.length + '/20'],
          ['Сургууль', d.schools.length],
          ['Ирсэн', d.attendance.checkedIn],
          ['Одоо байгаа', d.attendance.onSite],
        ].map(([k, v]) => (
          <div key={k} className="border p-3">
            <dt className="text-sm">{k}</dt>
            <dd className="font-display text-3xl font-black">{v}</dd>
          </div>
        ))}
      </dl>
      <form onSubmit={submit((f) => a.op({ action: 'task', title: value(f, 'title') }))}>
        <label>
          Шинэ ажил
          <input required name="title" maxLength={120} />
        </label>
        <button type="submit">Нэмэх</button>
      </form>
      {d.tasks.map((t) => (
        <label key={t.id} className={t.done ? 'line-through' : ''}>
          <input
            type="checkbox"
            checked={t.done}
            onChange={() => a.op({ action: 'toggle', id: t.id, done: !t.done })}
          />{' '}
          {t.title}
        </label>
      ))}
      <form onSubmit={submit((f) => a.op({ action: 'notice', text: value(f, 'text') }))}>
        <label>
          Самбарын мэдээ
          <textarea name="text" maxLength={500} defaultValue={d.notice} />
        </label>
        <button type="submit">Шинэчлэх</button>
      </form>
      <h2>Арга хэмжээ</h2>
      {d.phase === 'REGISTRATION_OPEN' && (
        <button
          onClick={() =>
            confirm('Бүртгэл хаах уу?') && a.send('live', { phase: 'REGISTRATION_CLOSED', countdownTo: null })
          }
        >
          Бүртгэл хаах
        </button>
      )}
      {d.phase === 'REGISTRATION_CLOSED' && (
        <button
          onClick={() =>
            confirm('Арга хэмжээг эхлүүлэх үү?') && a.send('live', { phase: 'EVENT_LIVE', countdownTo: null })
          }
        >
          Эхлүүлэх
        </button>
      )}
      {d.live && (
        <>
          <button
            onClick={() => a.send('submission-controls', { enabled: !d.submit, locked: d.submit, deadline: null })}
          >
            {d.submit ? 'Төсөл, төхөөрөмжийн захиалга хаах' : 'Төсөл хүлээн авах'}
          </button>
          <button
            onClick={() =>
              confirm('Арга хэмжээг дуусгах уу?') && a.send('live', { phase: 'EVENT_COMPLETED', countdownTo: null })
            }
          >
            Дуусгах
          </button>
        </>
      )}
    </>
  );
}
function Admin({ d, a, tab }: { d: Data<'admin'>; a: Actions; tab: string }) {
  const [q, search] = useState('');
  if (tab === 'results')
    return d.round?.state === 'published' ? (
      <a className="btn btn-dark" href={'/results/' + d.round.id}>
        Дүн харуулах
      </a>
    ) : d.round?.state === 'open' ? (
      <form
        onSubmit={submit(() =>
          a.send('rounds', { roundId: d.round.id, state: 'published', publicationApproved: true }),
        )}
      >
        <label>
          <input type="checkbox" required /> Бүх багийн нэр, төслийг нийтлэх зөвшөөрлийг тусад нь шалгасан. Дүн эцсийнх.{' '}
          {d.round.stage === 'final'
            ? 'Тэргүүн шагнал болон чиглэл бүрийн шагнал автоматаар тооцогдоно; нэг төсөл хоёр мөнгөн шагнал авахгүй.'
            : 'Олон нийтэд зөвхөн чиглэл бүрийн финалчид харагдана.'}
        </label>
        <button type="submit">Дүн нийтлэх</button>
      </form>
    ) : (
      <p>Шүүлт нээгдээгүй.</p>
    );
  return (
    <>
      <Issue />
      <label>
        Эрх шалгах · Нэр эсвэл хэрэглэгчийн дугаар
        <input type="search" onChange={(e) => search(e.target.value.toLowerCase())} />
      </label>
      {d.accounts
        .filter((x) => x.name.toLowerCase().includes(q) || x.id.includes(q))
        .map((x) => (
          <details key={x.id}>
            <summary>
              {x.name} · {x.id.slice(0, 8)}
            </summary>
            {Object.entries({
              organizer: 'Зохион байгуулагч',
              mentor: 'Ментор',
              judge: 'Шүүгч',
              volunteer: 'Ирц',
              sponsor: 'Түнш',
            } as const).map(([role, name]) => {
              const has = x.roles.some((r) => r === role);
              const approved = x.approved.some((r) => r === role);
              if (!has && ['mentor', 'judge', 'organizer'].includes(role))
                return (
                  <button
                    key={role}
                    onClick={() =>
                      confirm(x.name + ' · ' + name + '?') &&
                      a.send('/api/v2/staff', { action: 'approve', role, userId: x.id, enabled: !approved }, 'POST')
                    }
                  >
                    {name} · {approved ? 'Урилгаас хасах' : 'Урилгад зөвшөөрөх'}
                  </button>
                );
              const label = name + (has ? ' · Цуцлах' : ' · Олгох');
              return (
                <button
                  key={role}
                  onClick={() =>
                    confirm(x.name + ' · ' + label + '?') &&
                    a.send(
                      '/api/v2/os/roles',
                      { scope: { kind: 'event', id: DARKHAN }, userId: x.id, role },
                      has ? 'DELETE' : 'POST',
                    )
                  }
                >
                  {label}
                </button>
              );
            })}
          </details>
        ))}
    </>
  );
}
