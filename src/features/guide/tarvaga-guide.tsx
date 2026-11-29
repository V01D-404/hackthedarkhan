'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { ASSETS } from '@/components/brand/assets';
import { LIVE } from '@/lib/app-mode';
import { fallback, localAnswer, questions } from './faq';

export function TarvagaGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('Сайн уу! Бүртгэл, баг эсвэл бүтээл илгээх талаар асуугаарай.');
  const [busy, setBusy] = useState(false);

  async function ask(value: string) {
    const query = value.trim();
    if (!query || busy) return;
    setQuestion(query);
    const local = localAnswer(query);
    if (local || !LIVE) { setAnswer(local ?? fallback); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: query }) });
      const body: { answer?: string } = await response.json();
      setAnswer(response.ok && body.answer ? body.answer : fallback);
    } catch {
      setAnswer(fallback);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="fixed right-4 bottom-5 z-40 inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-charcoal bg-orange py-1 pr-4 pl-2 font-bold shadow-[3px_3px_0_var(--color-charcoal)]" aria-haspopup="dialog">
        <Image src={ASSETS.mascot.src} alt="" width={25} height={36} className="object-contain" />
        Тарвагаас асуу
      </button>
      <dialog ref={dialog} aria-labelledby="tarvaga-title" className="fixed inset-auto right-0 bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-auto rounded-t-2xl border-2 border-charcoal bg-paper p-5 backdrop:bg-charcoal/40 sm:right-4 sm:bottom-4 sm:w-[26rem] sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3"><h2 id="tarvaga-title" className="font-display text-3xl font-black">Тарвага туслах</h2><button type="button" onClick={() => dialog.current?.close()} className="btn btn-outline">Хаах</button></div>
        <p role="status" className="my-4 rounded-lg bg-orange-soft p-3">{busy ? 'Хариулт бэлдэж байна…' : answer}</p>
        <div className="flex flex-wrap gap-2">{questions.map(({ title }) => <button type="button" className="min-h-11 rounded-lg border border-line px-2 text-left text-sm font-semibold" disabled={busy} key={title} onClick={() => void ask(title)}>{title}</button>)}</div>
        <form onSubmit={submit} className="mt-4">
          <label htmlFor="tarvaga-question" className="field-label">Асуултаа бичээрэй</label>
          <p className="mb-2 text-sm text-muted">Хувийн мэдээлэл оруулахгүй байхыг хүсье.</p>
          <input id="tarvaga-question" className="input mb-2" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={240} required />
          <button type="submit" className="btn btn-primary" disabled={busy}>Асуух</button>
        </form>
        <Link href="/faq" className="mt-3 inline-flex min-h-11 items-center font-semibold text-cobalt underline">Түгээмэл асуултууд</Link>
      </dialog>
    </>
  );
}
