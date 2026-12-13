// End-to-end smoke test without the app: serve a static fixture page, record it through the real recorder,
// add a synthetic tone as "narration" for one scene, and render a short mp4 with Remotion.
//   npm --prefix video run smoke [-- --preset phone]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { PresetName } from '../lib/types';
import { Recorder, defaultChromium } from '../record/recorder';
import { ffmpeg, probeDurationMs, probeVideo } from '../render/media';
import { OUT, VIDEO_ROOT } from '../render/prepare';
import { renderTutorial } from '../render/render';

async function main() {
  const { values } = parseArgs({ options: { preset: { type: 'string', default: 'landscape' } } });
  const preset = values.preset as PresetName;
  const tutorial = preset === 'landscape' ? 'smoke' : 'smoke-' + preset;
  const html = readFileSync(path.join(__dirname, 'fixture.html'));
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const raw = path.join(OUT, 'raw');
  const rec = await Recorder.launch({ tutorial, preset, outDir: raw, executablePath: defaultChromium(), strict: true });
  const p = rec.page;
  try {
    await rec.goto(base + '/');
    await rec.scene('open');
    await rec.pause(400);
    await rec.moveTo(p.getByRole('link', { name: 'Бүртгэл' }), { label: 'Бүртгэл' });
    await rec.pause(300);
    await rec.scene('fill');
    await rec.type(p.getByLabel('Нэр'), 'Туршилт Сурагч', { label: 'Нэр' });
    await rec.select(p.getByLabel('Миний ур чадвар'), 'Код', { label: 'Миний ур чадвар' });
    await rec.scene('send');
    await rec.click(p.getByRole('button', { name: 'Хүсэлт илгээх' }), { label: 'Хүсэлт илгээх' });
    await rec.mark('status', p.getByRole('status'));
    await rec.pause(600);
    await rec.scene('scroll');
    await rec.scroll(500);
    await rec.pause(300);
  } finally {
    server.close();
  }
  const recorded = await rec.finish();
  console.log('recorded', path.relative(process.cwd(), recorded.video), statSync(recorded.video).size, 'bytes;', path.relative(process.cwd(), recorded.timeline));

  // Smoke config, narration and a synthetic 4.2 s tone for the "fill" scene (longer than the action → hold frames).
  const dir = path.join(OUT, 'smoke-inputs', tutorial);
  mkdirSync(path.join(dir, 'audio'), { recursive: true });
  const config = path.join(dir, 'config.json');
  writeFileSync(
    config,
    JSON.stringify(
      {
        tutorial,
        preset,
        intro: { minMs: 1500 },
        outro: { minMs: 1500 },
        scenes: [
          { id: 'open', zoom: { target: 'label:Бүртгэл', scale: 1.8 } },
          { id: 'fill', hold: 'end', zoom: { target: 'label:Нэр', start: 'scene' } },
          { id: 'send', zoom: { target: 'mark:status', start: 'event', scale: 1.6 } },
          { id: 'scroll', maxSpeed: 1.5 },
        ],
      },
      null,
      2,
    ),
  );
  const narration = path.join(dir, 'narration.json');
  writeFileSync(
    narration,
    JSON.stringify({
      tutorial,
      language: 'mn',
      scenes: {
        intro: ['Туршилтын бичлэг.'],
        open: ['Дээд цэснээс «Бүртгэл»-ийг олно.'],
        fill: ['Нэрээ бичээд ур чадвараа сонгоно. Энэ бол зохиомол жишээ өгөгдөл.'],
        send: ['«Хүсэлт илгээх»-ийг дарна.'],
        scroll: ['Доош гүйлгэнэ.'],
        outro: ['Баярлалаа.'],
      },
    }),
  );
  ffmpeg(['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4.2', '-ac', '1', '-q:a', '6', path.join(dir, 'audio', 'fill.mp3')]);
  console.log('synthetic tone fill.mp3:', probeDurationMs(path.join(dir, 'audio', 'fill.mp3')), 'ms');

  const result = await renderTutorial({
    tutorial,
    config,
    narration,
    audioDir: path.join(dir, 'audio'),
    timeline: recorded.timeline,
    video: recorded.video,
    cards: {
      intro: { index: '00', title: 'Туршилтын бичлэг', subtitle: 'Бичлэг → Remotion хоолойн шалгалт', notes: ['Зохиомол жишээ өгөгдөл — бодит хүн биш'] },
      outro: { title: 'Дууслаа', subtitle: '/tutorials', notes: [] },
    },
  });
  const rawMeta = probeVideo(recorded.video);
  const summary = {
    raw: { file: path.relative(VIDEO_ROOT, recorded.video), bytes: statSync(recorded.video).size, ...rawMeta },
    timeline: { file: path.relative(VIDEO_ROOT, recorded.timeline), events: JSON.parse(readFileSync(recorded.timeline, 'utf8')).events.length },
    mp4: { file: path.relative(VIDEO_ROOT, result.out), bytes: result.bytes, width: result.width, height: result.height, durationMs: result.durationMs, codec: result.codec },
    plannedMs: Math.round((result.props.durationInFrames / result.props.fps) * 1000),
    scenes: result.props.scenes.map((s) => ({ id: s.id, outMs: Math.round(s.outEnd - s.outStart), srcMs: s.srcEnd - s.srcStart })),
    warnings: result.warnings,
  };
  writeFileSync(path.join(OUT, tutorial + '.smoke.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
