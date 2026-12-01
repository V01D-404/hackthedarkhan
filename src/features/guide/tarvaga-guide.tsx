'use client';

import Image from 'next/image';
import { ArrowUp, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ASSETS } from '@/components/brand/assets';
import { LIVE } from '@/lib/app-mode';
import { fallback, localAnswer, questions } from './faq';

type Message = { from: 'user' | 'guide'; text: string };
const greeting: Message = { from: 'guide', text: 'Сайн уу! Hack the Darkhan-ийн бүртгэл, баг, бүтээл илгээх талаар асуугаарай.' };
const suggested = questions.slice(0, 3);

export function TarvagaGuide() {
  const panelId = useId();
  const dock = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([greeting]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const viewport = window.visualViewport;
    const element = dock.current;
    if (!viewport || !element) return;
    function resize() {
      if (!viewport || !element) return;
      element.style.setProperty('--tarvaga-keyboard', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
      element.style.setProperty('--tarvaga-viewport', viewport.height + 'px');
    }
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      element.style.removeProperty('--tarvaga-keyboard');
      element.style.removeProperty('--tarvaga-viewport');
    };
  }, [open]);

  useEffect(() => {
    const panel = history.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [open, messages, busy]);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }

  async function ask(value: string) {
    const query = value.trim();
    if (!query || sending.current) return;
    setQuestion('');
    setMessages((items) => [...items.slice(-18), { from: 'user', text: query }]);
    const local = localAnswer(query);
    let answer = local ?? fallback;
    if (!local && LIVE) {
      sending.current = true;
      setBusy(true);
      try {
        const response = await fetch('/api/guide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: query }),
          signal: AbortSignal.timeout(12000),
        });
        const body: { answer?: string } = await response.json();
        if (response.ok && body.answer) answer = body.answer;
      } catch {
        // The public FAQ fallback also works offline.
      } finally {
        sending.current = false;
        setBusy(false);
      }
    }
    setMessages((items) => [...items, { from: 'guide', text: answer }]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <div ref={dock} className="tarvaga-dock">
      <button ref={launcher} type="button" hidden={open} onClick={() => setOpen(true)} className="tarvaga-launcher items-center gap-2 rounded-full border border-line-strong bg-paper py-1 pr-4 pl-1.5 text-sm font-semibold shadow-[0_8px_24px_-12px_rgb(23_23_23/0.35)]" aria-expanded={open} aria-controls={open ? panelId : undefined}>
        <Image src={ASSETS.mascot.src} alt="" width={25} height={36} className="object-contain" />
        Тарвагаас асуу
      </button>
      {open && (
        <section id={panelId} role="region" aria-label="Tarvaga AI" onKeyDown={(event) => { if (event.key === 'Escape') close(); }} className="tarvaga-panel overflow-hidden border border-line-strong bg-paper shadow-[0_16px_40px_-20px_rgb(23_23_23/0.4)]">
          <header className="flex items-center gap-3 border-b border-line-strong bg-cream px-3 py-2">
            <Image src={ASSETS.mascot.src} alt="" width={24} height={35} className="object-contain" />
            <h2 className="grow font-display text-2xl font-bold">Tarvaga AI</h2>
            <button ref={closeButton} type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded border border-line-strong" aria-label="Хаах"><X size={20} aria-hidden /></button>
          </header>
          <div ref={history} className="tarvaga-history space-y-2 overflow-y-auto overscroll-contain p-3" role="log" aria-label="Харилцан яриа" aria-live="polite">
            {messages.map(({ from, text }, i) => (
              <p key={i} className={from === 'user' ? 'ml-auto w-fit max-w-[88%] rounded-xl rounded-br-sm bg-charcoal px-3 py-2 text-sm break-words whitespace-pre-wrap text-paper' : 'w-fit max-w-[92%] rounded-xl rounded-bl-sm bg-orange-soft px-3 py-2 text-sm break-words whitespace-pre-wrap'}>{text}</p>
            ))}
            {messages.length === 1 && <div className="flex flex-wrap gap-1.5">
              {suggested.map(({ title }) => <button type="button" className="min-h-10 rounded-full border border-line-strong px-2.5 py-1 text-left text-xs font-semibold hover:bg-cream" key={title} onClick={() => { closeButton.current?.focus({ preventScroll: true }); void ask(title); }}>{title}</button>)}
            </div>}
            {busy && <p className="w-fit rounded-lg bg-cream px-3 py-2 text-sm motion-safe:animate-pulse" role="status">Хариулж байна…</p>}
          </div>
          <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-paper p-3">
            <label htmlFor={panelId + '-question'} className="sr-only">Асуултаа бичээрэй</label>
            <input id={panelId + '-question'} className="input min-w-0 flex-1 text-base" placeholder="Асуултаа бичээрэй" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={240} required />
            <button type="submit" className="btn btn-primary size-11 shrink-0 !p-0" disabled={busy || !question.trim()} aria-label="Илгээх"><ArrowUp size={19} aria-hidden /></button>
          </form>
        </section>
      )}
    </div>
  );
}
