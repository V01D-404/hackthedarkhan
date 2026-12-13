import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseConfig } from '../lib/config';
import { buildPlan, findTarget } from '../lib/plan';
import {
  estimateSpeechMs,
  formatTimestamp,
  lineSay,
  lineText,
  narrationMs,
  normaliseCues,
  sceneCues,
  splitCue,
  toSrt,
  toVtt,
  wrap,
} from '../lib/subtitles';
import type { NarrationFile, Timeline } from '../lib/types';

test('timestamps for SRT and WebVTT', () => {
  assert.equal(formatTimestamp(0, ','), '00:00:00,000');
  assert.equal(formatTimestamp(3_723_456, ','), '01:02:03,456');
  assert.equal(formatTimestamp(61_001.4, '.'), '00:01:01.001');
  assert.equal(formatTimestamp(-5, '.'), '00:00:00.000');
});

test('wrap and splitCue respect line limits and sentence boundaries', () => {
  assert.deepEqual(wrap('нэг хоёр гурав', 8), ['нэг хоёр', 'гурав']);
  assert.deepEqual(wrap('нэг хоёр гурав', 7), ['нэг', 'хоёр', 'гурав']);
  const text =
    'Нүүр хуудаснаас «Бүртгэл» руу орно. Дараа нь «Builder · Оролцогч»-ийг сонгоно, доор нь нэвтрэх товч гарч ирнэ, энэ бол туршилтын өгөгдөл.';
  const cues = splitCue(text, 42, 2);
  assert.ok(cues.length >= 2);
  for (const c of cues) {
    const lines = c.split('\n');
    assert.ok(lines.length <= 2, c);
    for (const l of lines) assert.ok(l.length <= 42, `${l.length}: ${l}`);
  }
  assert.equal(cues[0], 'Нүүр хуудаснаас «Бүртгэл» руу орно.');
  assert.deepEqual(splitCue('   '), []);
  // A two-line cue is balanced.
  const [balanced] = splitCue('Энэ бол нэлээн урт өгүүлбэр бөгөөд хоёр мөрөнд хуваагдах ёстой юм.', 42, 2);
  const [l1, l2] = balanced.split('\n');
  assert.ok(Math.abs(l1.length - l2.length) < 12, balanced);
});

test('cue timing from audio shares the measured duration by length', () => {
  const cues = sceneCues({ lines: ['Нэг хоёр.', 'Гурав дөрөв тав зургаа.'], start: 1000, audioMs: 3000 });
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 1000);
  assert.equal(cues[1].end, 4000);
  assert.ok(cues[1].end - cues[1].start > cues[0].end - cues[0].start);
  // No audio: estimated reading time, at least 1.2 s per cue.
  const est = sceneCues({ lines: ['Тийм.'], start: 0 });
  assert.equal(est[0].end, 1200);
  assert.equal(estimateSpeechMs('x'.repeat(140), 14), 10_250);
  assert.equal(narrationMs(['Тийм.'], 2500), 2500);
  assert.equal(narrationMs(['Тийм.'], undefined), 1200);
});

test('line objects separate subtitle text from TTS respelling', () => {
  const l = { text: 'MCP холболт', say: 'Эм-Си-Пи холболт' };
  assert.equal(lineText(l), 'MCP холболт');
  assert.equal(lineSay(l), 'Эм-Си-Пи холболт');
  assert.equal(lineSay('энгийн'), 'энгийн');
});

test('SRT/VTT serialisation and overlap normalisation', () => {
  const cues = normaliseCues([
    { start: 2000, end: 2600, text: 'Хоёр' },
    { start: 0, end: 2100, text: 'Нэг' },
    { start: 3000, end: 2000, text: 'буруу' },
  ]);
  assert.deepEqual(cues, [
    { start: 0, end: 1920, text: 'Нэг' },
    { start: 2000, end: 2600, text: 'Хоёр' },
  ]);
  assert.equal(toSrt(cues), '1\n00:00:00,000 --> 00:00:01,920\nНэг\n\n2\n00:00:02,000 --> 00:00:02,600\nХоёр\n');
  assert.ok(toVtt(cues).startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:01.920\nНэг\n'));
});

const timeline: Timeline = {
  version: 1,
  tutorial: 'demo',
  preset: 'landscape',
  viewport: { width: 1920, height: 1080 },
  video: { width: 1920, height: 1080 },
  cursorStart: { x: 960, y: 540 },
  startedAt: '2026-12-13T00:00:00.000Z',
  durationMs: 6000,
  warnings: [],
  scenes: [
    { id: 'open', start: 500, end: 3000 },
    { id: 'send', start: 3000, end: 5500 },
  ],
  events: [
    { type: 'scene', t: 500, id: 'open' },
    { type: 'move', t: 600, end: 1400, from: { x: 960, y: 540 }, to: { x: 300, y: 200 }, label: 'Бүртгэл', box: { x: 250, y: 180, width: 100, height: 40 } },
    { type: 'click', t: 1500, x: 300, y: 200, label: 'Бүртгэл', box: { x: 250, y: 180, width: 100, height: 40 } },
    { type: 'scene', t: 3000, id: 'send' },
    { type: 'mark', t: 3100, name: 'form', box: { x: 600, y: 300, width: 700, height: 500 } },
    { type: 'click', t: 4000, x: 900, y: 700 },
  ],
};

test('buildPlan wires timing, zoom targets, clicks, cues and audio', () => {
  const config = parseConfig({
    tutorial: 'demo',
    scenes: [
      { id: 'open', zoom: { target: 'label:Бүртгэл', scale: 2 } },
      { id: 'send', hold: 'end', zoom: [{ target: 'mark:form', start: 'scene' }, { target: 'click:5' }] },
    ],
  });
  const narration: NarrationFile = {
    tutorial: 'demo',
    language: 'mn',
    scenes: { intro: ['Сайн байна уу.'], open: ['Бүртгэл рүү орно.'], send: ['Илгээнэ.'], outro: ['Баярлалаа.'] },
  };
  const { props, warnings } = buildPlan({
    timeline,
    config,
    narration,
    audio: { send: { src: 'audio/send.mp3', durationMs: 6000 } },
    videoSrc: 'screen.mp4',
    cards: { intro: { index: '01', title: 'Т', subtitle: 'С', notes: [] }, outro: { title: 'Т', subtitle: 'С', notes: [] } },
  });
  assert.deepEqual(warnings, ['scene "send": zoom target click:5 not found']);
  // send: 2.5 s of action, 0.35 + 6 + 0.45 s needed → 4.3 s hold at the end.
  const send = props.scenes.find((s) => s.id === 'send')!;
  assert.equal(send.outEnd - send.outStart, 6800);
  assert.deepEqual(props.audio, [{ src: 'audio/send.mp3', startMs: send.voiceStart, durationMs: 6000 }]);
  assert.equal(props.zooms.length, 2);
  assert.equal(props.zooms[0].transform.scale, 2);
  const open = props.scenes.find((s) => s.id === 'open')!;
  // label target = the move at src 600 → out open+100, minus the 400 ms lead, clamped to the scene start.
  assert.equal(props.zooms[0].start, open.outStart);
  assert.equal(props.zooms[0].end, open.outEnd);
  assert.equal(props.zooms[1].start, send.outStart);
  assert.equal(props.clicks.length, 2);
  assert.equal(props.clicks[0].out, open.outStart + 1000);
  assert.equal(props.durationInFrames, Math.ceil((props.segments.at(-1)!.outEnd / 1000) * 30));
  const sendCue = props.cues.find((c) => c.text === 'Илгээнэ.')!;
  assert.equal(sendCue.start, send.voiceStart);
  assert.equal(sendCue.end, send.voiceStart + 6000);
  assert.equal(props.cues[0].text, 'Сайн байна уу.');
  assert.equal(findTarget(timeline.events, 'click')?.t, 1500);
});

test('every shipped config parses and every narration file is well-formed', () => {
  const root = path.join(__dirname, '..');
  const configs = readdirSync(path.join(root, 'config')).filter((f) => f.endsWith('.json'));
  assert.ok(configs.length >= 7, 'one config per tutorial');
  for (const f of configs) {
    const c = parseConfig(JSON.parse(readFileSync(path.join(root, 'config', f), 'utf8')), f);
    const nf = path.join(root, 'narration', c.tutorial + '.mn.json');
    const n = JSON.parse(readFileSync(nf, 'utf8')) as NarrationFile;
    assert.equal(n.tutorial, c.tutorial);
    assert.ok(n.scenes.intro?.length && n.scenes.outro?.length, `${f}: intro and outro narration`);
    for (const s of c.scenes) assert.ok(n.scenes[s.id]?.length, `${f}: narration for scene ${s.id}`);
    for (const [id, lines] of Object.entries(n.scenes)) {
      for (const l of lines) {
        const text = lineText(l);
        assert.ok(text.trim().length > 0, `${id}: empty line`);
        assert.ok(!/@(?!fixture\.test)/.test(text), `${id}: no real e-mail addresses`);
      }
    }
  }
});

test('narration-only subtitles lay scenes end to end after the intro card', async () => {
  const { narrationOnlyCues } = await import('../subtitles/build');
  const config = parseConfig({ tutorial: 'x', scenes: [{ id: 'a' }, { id: 'b', minMs: 9000 }], intro: { minMs: 3000 }, outro: { minMs: 2000 } });
  const narration: NarrationFile = { tutorial: 'x', language: 'mn', scenes: { intro: ['Сайн байна уу.'], a: ['Нэг.'], b: ['Хоёр.'], outro: ['Баяртай.'] } };
  const cues = narrationOnlyCues(config, narration, { a: 2000 });
  assert.deepEqual(
    cues.map((c) => c.text),
    ['Сайн байна уу.', 'Нэг.', 'Хоёр.', 'Баяртай.'],
  );
  // intro: max(3000, 350 + 1200 + 450) = 3000 → scene a voice at 3000 + 350, lasting the measured 2000 ms.
  assert.equal(cues[1].start, 3350);
  assert.equal(cues[1].end, 5350);
  // a lasts 350 + 2000 + 450 = 2800 → b starts at 5800 (+350); b holds 9000 → outro at 14800 (+350).
  assert.equal(cues[2].start, 6150);
  assert.equal(cues[3].start, 15150);
});
