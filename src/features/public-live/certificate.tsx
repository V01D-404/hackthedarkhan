'use client';

// Public certificate verification by code (after results are published). Shows no contact data.
import { Award, BadgeCheck, CircleX } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n/lang';

interface Cert { code: string; kind: string; holder: string; project: string; track: string; issued: string; valid: boolean }

async function fetchCert(c: string): Promise<Cert | 'missing'> {
  const r = await fetch(`/api/certificates/${encodeURIComponent(c.trim().toUpperCase())}`, { cache: 'no-store' });
  return r.ok ? (await r.json()).data : 'missing';
}

export function CertificateVerify() {
  const { t } = useLang();
  const [code, setCode] = useState('');
  const [cert, setCert] = useState<Cert | null | 'missing'>(null);
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('code') ?? '';
    const id = setTimeout(() => {
      setCode(initial);
      if (initial) void fetchCert(initial).then(setCert);
    }, 0);
    return () => clearTimeout(id);
  }, []);
  const check = async (c: string) => setCert(await fetchCert(c));
  const kind = (k: string) => (k === 'grand' ? 'Grand Prize' : k === 'category' ? t('Чиглэлийн ялагч', 'Category winner') : t('Оролцооны гэрчилгээ', 'Certificate of participation'));
  return (
    <section className="mx-auto max-w-2xl px-5 py-12 md:py-20">
      <h1 className="h-page">{t('Гэрчилгээ шалгах', 'Verify a certificate')}</h1>
      <p className="mt-2 text-muted">{t('Гэрчилгээн дээрх кодыг оруулж жинхэнэ эсэхийг шалгана.', 'Enter the code printed on the certificate to check that it is genuine.')}</p>
      <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void check(code); }}>
        <label className="sr-only" htmlFor="cert-code">{t('Код', 'Code')}</label>
        <input id="cert-code" className="input min-w-0 flex-1 font-mono uppercase sm:max-w-xs" placeholder="HTD27-XXXXXXXXXX" value={code} onChange={(e) => setCode(e.target.value)} required pattern="[Hh][Tt][Dd]27-[A-Za-z0-9]{10}" />
        <button className="btn btn-primary">{t('Шалгах', 'Verify')}</button>
      </form>
      {cert === 'missing' && <p role="alert" className="mt-6 flex items-center gap-2 font-semibold text-danger"><CircleX className="size-5" aria-hidden />{t('Ийм гэрчилгээ олдсонгүй (эсвэл үр дүн нийтлэгдээгүй).', 'No such certificate (or results are not published).')}</p>}
      {cert && cert !== 'missing' && (
        <article className="anim-rise relative mt-8 overflow-hidden rounded-lg border border-line-strong bg-paper p-8">
          <Image src="/brand/mark_transparent_derived.webp" alt="" width={96} height={96} className="absolute -top-2 -right-2 w-24 opacity-90" />
          <p className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] uppercase">{cert.valid ? <><BadgeCheck className="size-4 text-success" aria-hidden />{t('Хүчинтэй', 'Valid')}</> : <><CircleX className="size-4 text-danger" aria-hidden />{t('Хүчингүй болсон', 'Revoked')}</>}</p>
          <p className="mt-4 text-3xl leading-none font-bold tracking-[-0.02em]"><Award className="mr-2 inline size-7 text-orange-ink" aria-hidden />{kind(cert.kind)}</p>
          <p className="mt-6 text-sm text-muted">{t('Олгосон', 'Awarded to')}</p>
          <p className="text-4xl font-bold tracking-[-0.02em]">{cert.holder}</p>
          {cert.project && <p className="mt-2 text-lg">“{cert.project}”</p>}
          <p className="mt-6 font-mono text-xs text-muted">{cert.code} · {cert.issued}</p>
        </article>
      )}
    </section>
  );
}
