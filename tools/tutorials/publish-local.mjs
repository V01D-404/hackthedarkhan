// Copy only the seven checked exports into the local Next public tree.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const output = join(process.cwd(), 'public/media/tutorials');
mkdirSync(output, { recursive: true });
for (const slug of ['builder', 'mentor', 'team', 'submit', 'organizer', 'judge', 'mcp']) {
  const dest = join(output, slug),
    source = join(process.argv[2], slug);
  const captions = readFileSync(source + '.mn.srt', 'utf8');
  writeFileSync(dest + '.mn.vtt', 'WEBVTT\n\n' + captions.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2'));
  copyFileSync(source + '.mn.srt', dest + '.mn.srt');
  copyFileSync(source + '.mp4', dest + '.mp4');
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    '1',
    '-i',
    dest + '.mp4',
    '-frames:v',
    '1',
    '-vf',
    'scale=1280:-2',
    dest + '.webp',
  ]);
}
