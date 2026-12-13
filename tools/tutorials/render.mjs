// Run outside the web bundle. See README.md for the local-only edit project.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import edits from './edit.mjs';
import narration from './narration.json' with { type: 'json' };
const fps = 24,
  W = 1920,
  H = 1080,
  tempo = 0.89,
  lead = 1.5,
  rate = 48000;
const base = process.argv[2];
const orange = '#f04416',
  ink = '#171717',
  paper = '#fff9ed',
  blue = '#0648ae';
const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 23).replace('.', ',');
const clamp = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => 1 - (1 - clamp(t)) ** 4;
const duration = (file) =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
const pad = (n) => String(n).padStart(2, '0');

function backing(len, shots) {
  const track = new Float32Array(Math.ceil(len * rate));
  function pluck(time, hz, amount, decay) {
    const start = Math.round(rate * time);
    for (let i = 0; i < rate * decay * 6 && start + i < track.length; i++) {
      const t = i / rate,
        phase = t * hz * 2 * Math.PI;
      track[start + i] +=
        amount * Math.min(1, t * 190) * Math.exp(-t / decay) * (Math.sin(phase) + 0.13 * Math.sin(phase * 2.005));
    }
  }
  [440, 660, 880].forEach((h, i) => pluck(0.12 + i * 0.11, h, 0.095, 0.21));
  const phrase = [
    146.83, 220, 329.63, 293.66, 123.47, 185, 293.66, 369.99, 110, 220, 277.18, 329.63, 98, 146.83, 246.94, 293.66,
  ];
  for (let i = 0; i * 0.38 < len; i++) pluck(i * 0.38, phrase[i % phrase.length], i % 4 === 0 ? 0.035 : 0.014, 0.42);
  for (const shot of shots) {
    pluck(shot.start + 0.52, 920, 0.043, 0.034);
    pluck(shot.start + 0.57, 660, 0.03, 0.065);
  }
  [587, 880].forEach((h, i) => pluck(len - 0.63 + i * 0.12, h, 0.071, 0.15));
  for (let i = 0; i < track.length; i++) track[i] *= clamp((len - i / rate) / 0.4);
  return Buffer.from(track.buffer);
}

async function film(slug, parts) {
  let length = 0;
  const shots = [],
    files = [];
  for (const part of parts) {
    const [title, frames] = edits[part];
    const file = join(base, part + '.mp3');
    const captions = narration[part].split(/(?<=\.) /u);
    if (captions.length !== frames.length) throw Error(part + ' needs one sentence per shot');
    const seconds = duration(file);
    const offset = length + lead;
    files.push({ file, offset });
    for (let j = 0; j < frames.length; j++) {
      const [time, name, x, y, zoom, label] = frames[j];
      const folder = join(base, 'source');
      const takes = readdirSync(folder)
        .filter((file) => file.startsWith(name + '-') && /^\d{3}\.png$/.test(file.slice(name.length + 1)))
        .sort();
      // Alternate wide views and recorded actions without repeating the same typing on nearby shots.
      const useTake = (name !== 'mcp' || j === 1) && (name !== 'scanner' || !j) && (name !== 'project' || j === 2);
      const sequence = useTake && takes.length ? takes : [name + '-1440.png'];
      const source = await Promise.all(sequence.map((file) => loadImage(join(folder, file))));
      shots.push({
        start: offset + time / tempo,
        end: offset + (frames[j + 1]?.[0] ?? seconds) / tempo,
        caption: captions[j],
        label,
        title,
        source,
        x,
        y,
        zoom,
        first: j === 0,
      });
    }
    length = offset + seconds / tempo + 0.75;
  }
  const stem = join(base, slug),
    backingFile = stem + '.f32';
  writeFileSync(
    stem + '.mn.srt',
    shots.map((s, i) => i + 1 + '\n' + clock(s.start) + ' --> ' + clock(s.end) + '\n' + s.caption + '\n').join('\n'),
  );
  writeFileSync(backingFile, backing(length, shots));
  const inputs = files.flatMap(({ file }) => ['-i', file]);
  const mix =
    files
      .map(
        ({ offset }, i) =>
          '[' +
          (i + 2) +
          ':a]atempo=' +
          tempo +
          ',loudnorm=I=-16:TP=-2:LRA=7,aresample=48000,adelay=' +
          Math.round(offset * 1000) +
          ':all=1[v' +
          i +
          '];',
      )
      .join('') +
    '[1:a]' +
    files.map((_, i) => '[v' + i + ']').join('') +
    'amix=inputs=' +
    (files.length + 1) +
    ':normalize=0,alimiter=limit=0.92:level=false[a]';
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      '1920x1080',
      '-r',
      '24',
      '-i',
      '-',
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-i',
      backingFile,
      ...inputs,
      '-filter_complex',
      mix,
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      stem + '.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(ff, 'close');
  const canvas = createCanvas(W, H),
    c = canvas.getContext('2d');
  const mark = await loadImage(join(base, 'source', 'mark.webp'));
  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function text(s, x, y, size, color, max = 1800, weight = 'bold') {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px "DejaVu Sans"';
    c.fillText(s, x, y, max);
  }
  for (let frame = 0; frame < Math.ceil(length * fps); frame++) {
    const t = frame / fps;
    const index = Math.max(
      0,
      shots.findLastIndex((s) => t >= s.start - (s.first ? lead : 0)),
    );
    const s = shots[index],
      dt = t - s.start;
    box(0, 0, W, H, ink);
    if (dt < 0) {
      const intro = dt + lead;
      box(0, 0, W, H, blue);
      const sz = 264 * ease(intro * 2);
      c.drawImage(mark, 126, 490 - sz, sz, sz);
      text('HACK THE DARKHAN   /   2027', 128, 598, 39, paper);
      text(s.title.toUpperCase(), 120 + 140 * (1 - ease((intro - 0.12) * 2)), 795, 144, paper, 1640);
      box(0, 0, W * ease((intro - 1.17) * 3), H, orange);
    } else {
      c.drawImage(mark, 56, 58, 88, 86);
      text('HACK THE', 57, 199, 32, paper);
      text('DARKHAN', 57, 236, 32, paper);
      text(pad(index + 1), 44, 525, 181, orange);
      text('/ ' + pad(shots.length), 62, 582, 37, paper);
      text(s.label, 62, 674, 41, paper, 268);
      text('ТУРШИЛТЫН', 62, 793, 24, paper);
      text('ОРЧИН', 62, 827, 24, paper);
      const w = 1480,
        h = 832,
        left = 380,
        top = 48;
      const z = 1 + (s.zoom - 1) * ease(dt / 0.94);
      const scale = (w / 1440) * z;
      const dx = Math.max(w - 1440 * scale, Math.min(0, w * 0.5 - s.x * scale));
      const dy = Math.max(h - 900 * scale, Math.min(0, h * 0.5 - s.y * scale));
      c.save();
      c.beginPath();
      c.rect(left, top, w, h);
      c.clip();
      c.translate(left + dx, top + dy);
      const duration = s.end - s.start;
      const action = clamp((dt - 0.32) / Math.min(1.65, duration * 0.52));
      const take = Math.round(action * (s.source.length - 1));
      c.drawImage(s.source[take], 0, 0, 1440 * scale, 900 * scale);
      const x = s.x * scale + (1 - ease(dt / 0.52)) * 86,
        y = s.y * scale + (1 - ease(dt / 0.52)) * 93;
      c.translate(x, y);
      if (dt > 0.52 && dt < 1.14) {
        c.strokeStyle = blue;
        c.lineWidth = 6;
        c.globalAlpha = 1 - (dt - 0.52) / 0.62;
        c.beginPath();
        c.arc(0, 0, 16 + 70 * (dt - 0.52), 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(16, 53);
      c.lineTo(26, 29);
      c.lineTo(51, 24);
      c.closePath();
      c.fillStyle = blue;
      c.strokeStyle = paper;
      c.lineWidth = 5;
      c.stroke();
      c.fill();
      c.restore();
      c.textAlign = 'center';
      const words = s.caption.split(' '),
        half = Math.round(words.length / 2);
      if (s.caption.length > 65) {
        text(words.slice(0, half).join(' '), 960, 950, 42, paper, 1750);
        text(words.slice(half).join(' '), 960, 1004, 42, paper, 1750);
      } else text(s.caption, 960, 978, 44, paper, 1730);
      c.textAlign = 'left';
      box(0, 1066, (W * t) / length, 14, orange);
      if (s.first && dt < 0.32) box(W * ease(dt / 0.32), 0, W, H, orange);
    }
    if (!ff.stdin.write(canvas.data())) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  if ((await done)[0] !== 0) throw Error('Encoder failed');
  unlinkSync(backingFile);
  console.log(slug, length.toFixed(2));
}
(async () => {
  for (const name of ['builder', 'mentor', 'team', 'submit', 'organizer', 'judge', 'mcp']) {
    if (!process.argv[3] || process.argv[3] === name)
      await film(name, name === 'judge' ? ['checkin', 'judge'] : [name]);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
