// Login workspace selector. Server-rendered list of links only (no client state): the entries come from
// `workspaceChoices` on the server, so an account never sees a workspace it cannot open.
import { DEFAULT_LANG, l, pick } from '@/lib/i18n/core';
import type { WorkspaceChoices } from '@/server/darkhan-workspaces';

export function WorkspaceSelector({
  denied,
  choices,
  accountHref,
  applyHref,
}: {
  denied?: boolean;
  choices: WorkspaceChoices;
  accountHref: string;
  applyHref: string;
}) {
  const { items, next, mfaPending } = choices;
  return (
    <section aria-labelledby="workspace-title" className="max-w-2xl">
      <h1 id="workspace-title">{items.length ? 'Ажлын хэсгээ сонгоно уу' : 'Нээлттэй ажлын хэсэг алга'}</h1>
      {denied && (
        <p role="status" className="notice">
          {pick(l('Танд энэ ажлын талбарт нэвтрэх эрх байхгүй.', 'Your account does not have access to that workspace.'), DEFAULT_LANG)}
        </p>
      )}
      {items.length > 0 && (
        <>
          <p>
            Эрх бүр өөрийн хаягаар нээгдэнэ. Нэг хэсгээс нөгөөд шилжихдээ энэ жагсаалт руу буцаж сонгоно уу.
          </p>
          <ul className="grid gap-3 p-0" aria-label="Таны ажлын хэсгүүд">
            {items.map((item) => (
              <li key={item.space} className="list-none">
                <a
                  href={item.href}
                  className="block rounded-md border-2 border-charcoal bg-paper p-4 no-underline hover:bg-charcoal hover:text-paper focus-visible:bg-charcoal focus-visible:text-paper"
                >
                  <span className="block font-display text-2xl font-black">{item.label}</span>
                  <span className="mt-1 block">{item.summary}</span>
                  {item.status && <span className="mt-2 block font-semibold">{item.status}</span>}
                  {item.host && <span className="mt-2 block text-sm opacity-80">{item.host}</span>}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {mfaPending && (
        <p className="notice" role="note">
          Ажилтны эрх (ментор, шүүгч, ирц, зохион байгуулагч, админ) зөвхөн баталгаажсан имэйл, хоёр алхамт
          баталгаажуулалттай нэвтэрсний дараа энд гарна. <a className="underline" href={accountHref}>Хувийн тохиргоо</a>
        </p>
      )}
      {next === 'mfa' && (
        <p>
          <a className="btn btn-primary" href={accountHref}>
            Хоёр алхамт баталгаажуулалт идэвхжүүлэх
          </a>
        </p>
      )}
      {next === 'none' && (
        <>
          <p>
            Танд одоогоор нээгдсэн эрх алга. Builder-ээр оролцох бол бүртгэлийн хүсэлт илгээнэ үү; урилгаар ажилтны эрх
            авсан бол зохион байгуулагч баталгаажуулахыг хүлээнэ үү.
          </p>
          <p>
            <a className="btn btn-outline" href={applyHref}>
              Бүртгэлийн мэдээлэл
            </a>
          </p>
        </>
      )}
    </section>
  );
}
