'use client';

import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { Panel, StatusTag } from '@/components/ui/primitives';
import { SKILLS } from '@/lib/demo/config';
import { useDemo } from '@/lib/demo/store';
import type { Skill } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';

export function AnonymousApply({ manageOnly = false }: { manageOnly?: boolean } = {}) {
  const { t, lang } = useLang();
  const { extra } = useDemo();
  const tracks = extra?.trackSeats.filter((track) => !track.archived) ?? [];
  const [stage, setStage] = useState<'request' | 'skills' | 'saved' | 'withdrawn'>('request');
  const [track, setTrack] = useState('');
  const [size, setSize] = useState(1);
  const [code, setCode] = useState('');
  const [reopen, setReopen] = useState(manageOnly);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const freshCode = useRef('');
  const normalized = code.toLowerCase().replace(/[\s–-]/g, '');
  const validCode = /^[0-9a-f]{32}$/.test(normalized);
  const formatted = code.match(/.{1,8}/g)?.join('–') ?? '';

  async function send(method: 'POST' | 'PATCH' | 'DELETE', payload: object) {
    if (pending) return false;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/event-interest', {
        method, headers: { 'content-type': 'application/json' }, credentials: 'omit',
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) {
        setError(response.status === 404 ? t('Энэ код олдсонгүй. Кодоо шалгаарай.', 'Code not found. Check your code.') :
          body.message?.[lang] || t('Хадгалж чадсангүй. Дахин оролдоно уу.', 'Could not save. Please try again.'));
        return false;
      }
      return true;
    } catch {
      setError(t('Холболт тасарлаа. Дахин оролдоно уу.', 'Connection failed. Please try again.'));
      return false;
    } finally {
      setPending(false);
    }
  }
  async function request(e: FormEvent) {
    e.preventDefault();
    if (manageOnly || !track || pending) return;
    freshCode.current ||= crypto.randomUUID().replaceAll('-', '');
    if (await send('POST', { code: freshCode.current, track, size })) {
      setCode(freshCode.current);
      setStage('skills');
    }
  }
  async function saveSkills(e: FormEvent) {
    e.preventDefault();
    if (validCode && skills.length && await send('PATCH', { code: normalized, skills })) setStage('saved');
  }
  async function withdraw() {
    if (validCode && window.confirm(t('Оролцох хүсэлтээ бүрмөсөн цуцлах уу?', 'Permanently withdraw this request?')) &&
      await send('DELETE', { code: normalized })) setStage('withdrawn');
  }

  return <div className="max-w-3xl space-y-4">
    {error && <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">{error}</p>}
    {stage === 'request' && !reopen && <Panel title={t('Оролцох хүсэлт', 'Participation request')} eyebrow={t('АЛХАМ 1 / 2', 'STEP 1 / 2')}
      actions={<StatusTag tone="success">{t('Хүсэлт нээлттэй', 'Requests open')}</StatusTag>}>
      <p className="mb-4 text-sm text-muted">{t('Баг бүр нэг удаа хүсэлт илгээнэ. Ганцаараа бол 1 гэж сонго. Суудал болон оролцох эрхийг зохион байгуулагч дараа нь баталгаажуулна.', 'Submit once per team. Choose 1 if solo. The organizer confirms seats and eligibility separately.')}</p>
      <form onSubmit={request} className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">{t('Бүтээлийн чиглэл', 'Project track')}
          <select className="input" value={track} onChange={(e) => setTrack(e.target.value)} required>
            <option value="">{t('Чиглэл сонгох', 'Choose a track')}</option>
            {tracks.map((x) => <option key={x.id} value={x.id}>{lang === 'mn' ? x.name : x.nameEn || x.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">{t('Багийн хүний тоо', 'Team size')}
          <select className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
        <button className="btn btn-primary sm:justify-self-start" disabled={pending || !track}>{pending ? t('Илгээж байна…', 'Sending…') : t('Оролцох хүсэлт илгээх', 'Send participation request')} <ArrowRight size={16} aria-hidden /></button>
      </form>
      <button className="mt-4 text-sm font-semibold underline underline-offset-4" type="button" onClick={() => setReopen(true)}>{t('Лавлах кодтой бол', 'I have a reference code')}</button>
    </Panel>}
    {stage === 'request' && reopen && <Panel title={t('Кодоор хүсэлтээ удирдах', 'Manage a request with its code')}>
      <label className="grid gap-1 text-sm font-semibold">{t('Лавлах код', 'Reference code')}<input className="input font-mono" value={code} onChange={(e) => setCode(e.target.value)} maxLength={36} autoComplete="off" spellCheck={false} /></label>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-primary" type="button" disabled={!validCode} onClick={() => { setCode(normalized); setStage('skills'); }}>{t('Ур чадвар оруулах', 'Enter skills')}</button>
        {!manageOnly && <button className="btn btn-outline" type="button" onClick={() => { setReopen(false); setCode(''); }}>{t('Буцах', 'Back')}</button>}
      </div>
    </Panel>}
    {(stage === 'skills' || stage === 'saved') && <Panel title={stage === 'saved' ? t('Ур чадвар хадгаллаа', 'Skills saved') : t('Багийн ур чадвар', 'Team skills')} eyebrow={t('АЛХАМ 2 / 2', 'STEP 2 / 2')}>
      <p className="text-sm font-semibold">{reopen ? t('Таны оруулсан код', 'The code you entered') : t('Оролцох хүсэлт хүлээн авлаа.', 'Participation request received.')}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-line bg-cream px-3 py-2">
        <code className="break-all font-mono text-sm font-bold">{formatted}</code>
        <button type="button" className="btn btn-sm btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(normalized); setCopied(true); } catch { setCopied(false); } }}><Copy size={14} aria-hidden />{copied ? t('Хуулсан', 'Copied') : t('Хуулах', 'Copy')}</button>
      </div>
      <p className="mt-2 text-xs text-muted">{t('Кодоо хадгалаарай. Энэ бол лавлах код, QR тасалбар эсвэл суудлын баталгаа биш. Нэр, холбоо барих мэдээлэл огт асуухгүй.', 'Keep this reference code. It is not a ticket or a guaranteed seat. No name or contact details are requested.')}</p>
      {stage === 'skills' && <form className="mt-5" onSubmit={saveSkills}>
        <fieldset>
          <legend className="text-sm font-bold">{t('Багийнхаа чадвараас 1–4-ийг сонго', 'Choose 1–4 team skills')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SKILLS.map((s) => {
              const selected = skills.includes(s.id);
              return <button key={s.id} type="button" aria-pressed={selected} disabled={!selected && skills.length >= 4} className={selected ? 'btn btn-sm btn-dark' : 'btn btn-sm btn-outline'} onClick={() => setSkills((previous) => previous.includes(s.id) ? previous.filter((x) => x !== s.id) : [...previous, s.id])}>{selected && <Check size={14} aria-hidden />}{t(s.label)}</button>;
            })}
          </div>
        </fieldset>
        <button className="btn btn-primary mt-4" disabled={pending || !skills.length}>{t('Ур чадвар хадгалах', 'Save skills')}</button>
      </form>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
        {stage === 'saved' && <button type="button" className="btn btn-sm btn-outline" onClick={() => setStage('skills')}>{t('Засах', 'Edit skills')}</button>}
        <button type="button" className="btn btn-sm btn-ghost" disabled={pending} onClick={withdraw}>{t('Хүсэлтээ цуцлах', 'Withdraw request')}</button>
      </div>
    </Panel>}
    {stage === 'withdrawn' && <Panel title={t('Хүсэлтийг цуцаллаа', 'Request withdrawn')}><p className="text-sm text-muted">{t('Хүсэлт болон сонгосон ур чадварыг устгалаа.', 'Your request and selected skills have been deleted.')}</p></Panel>}
  </div>;
}
