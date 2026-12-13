'use client';
import { useState, useEffect } from 'react';
const key = 'htd-staff-code';
const titles = { mentor: 'Ментор', judge: 'Шүүгч', organizer: 'Зохион байгуулагч' };
async function post(data: unknown, preview = false) {
  const result = await fetch('/api/v2/staff' + (preview ? '/preview' : ''), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!result.ok) throw Error('Урилга, бүртгэл эсвэл хоёр алхамт баталгаажуулалтаа шалгана уу.');
  return result.json();
}
export function CodeEntry() {
  return (
    <form
      className="my-4 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const code = new FormData(e.currentTarget).get('code');
        if (location.pathname === '/staff') {
          sessionStorage.setItem(key, String(code).trim());
          location.reload();
        } else {
          const target = new URL('/staff', location.origin);
          target.hash = String(code).trim();
          window.location.href = target.href;
        }
      }}
    >
      <label>
        Урилгын код
        <input className="input" autoComplete="off" name="code" required maxLength={24} minLength={24} />
      </label>
      <button className="btn btn-outline" type="submit">
        Код шалгах
      </button>
    </form>
  );
}
export function Claim({ logged, mfa }: { logged: boolean; mfa: boolean }) {
  const [role, show] = useState<keyof typeof titles>();
  const [error, set] = useState('');
  useEffect(() => {
    const token = location.hash.slice(1) || sessionStorage.getItem(key);
    if (!token) return;
    history.replaceState(null, '', '/staff');
    sessionStorage.setItem(key, token);
    post({ token }, true)
      .then((r) => show(r.role))
      .catch((e) => {
        sessionStorage.removeItem(key);
        set(e.message);
      });
  }, []);
  return (
    <>
      <h1>{role ? titles[role] + ' · Урилга' : 'Урилга'}</h1>
      <p role="status">{error}</p>
      {!role ? (
        <CodeEntry />
      ) : (
        <>
          <p>
            Админы жагсаалтад зөвшөөрсөн бүртгэлээр нэвтэрч, имэйл болон хоёр алхамт баталгаажуулалтаа хийнэ үү. Код
            дангаараа эрх олгохгүй.
          </p>
          {!logged ? (
            <>
              <a className="btn btn-primary" href="/login?next=/staff">
                Нэвтрэх
              </a>{' '}
              <a href="/register?next=/staff">Бүртгэл үүсгэх</a>
            </>
          ) : !mfa ? (
            <a className="btn btn-primary" href="/account">
              Хоёр алхамт баталгаажуулалт
            </a>
          ) : (
            <button
              className="primary"
              onClick={async () => {
                try {
                  await post({ action: 'claim', token: sessionStorage.getItem(key) });
                  sessionStorage.removeItem(key);
                  window.location.replace('/event' + (role === 'mentor' ? '?apply=mentor' : ''));
                } catch {
                  set('Энэ бүртгэлд урилга идэвхжээгүй. Админаас жагсаалтаа шалгуулна уу.');
                }
              }}
            >
              Урилга хүлээн авах
            </button>
          )}
        </>
      )}
      <p>
        <a className="link-underline" href="/event">
          Бүртгэл рүү буцах
        </a>
      </p>
    </>
  );
}
export function Issue() {
  const [role, select] = useState('judge');
  const [message, set] = useState('');
  const [link, update] = useState('');
  const manage = async (action: string) => {
    if (!confirm('Өмнөх код хүчингүй болно. Үргэлжлүүлэх үү?')) return;
    try {
      const r = await post({ action, role });
      update(r.token ? (r.origin || location.origin) + '/staff#' + r.token : '');
      set(r.token ? 'Код 24 цаг хүчинтэй. Зөвхөн зөвшөөрсөн хүмүүст дамжуулна уу.' : 'Код хүчингүй боллоо.');
    } catch {
      set('Код үүсгэх эрхээ шалгана уу.');
    }
  };
  return (
    <details>
      <summary>Ажилтны урилга</summary>
      <p>
        Баталгаажсан хэрэглэгчийг доорх жагсаалтаас урилгад зөвшөөрнө. Нэг кодыг олон хүн ашиглаж болно. Код цуцлахад
        өмнө олгосон эрх хэвээр үлдэнэ.
      </p>
      <label>
        Эрх
        <select
          value={role}
          onChange={(e) => {
            select(e.target.value);
            update('');
            set('');
          }}
        >
          {Object.entries(titles).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button className="primary" onClick={() => manage('issue')}>
        Код үүсгэх
      </button>
      <button onClick={() => manage('revoke')}>Код цуцлах</button>
      <p role="status">{message}</p>
      {link && (
        <>
          <label>
            Урилгын код
            <input readOnly onFocus={(e) => e.target.select()} value={link.split('#')[1]} />
          </label>
          <label>
            Холбоос
            <input readOnly onFocus={(e) => e.target.select()} value={link} />
          </label>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                set('Хууллаа.');
              } catch {
                set('Холбоосыг сонгож хуулна уу.');
              }
            }}
          >
            Холбоос хуулах
          </button>
        </>
      )}
    </details>
  );
}
