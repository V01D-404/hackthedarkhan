// ffmpeg/ffprobe helpers for the render CLI. Uses the system binaries when present, otherwise the copies that
// ship with Remotion's compositor package (video/node_modules/@remotion/compositor-*).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const VIDEO_ROOT = path.resolve(__dirname, '..');

function compositorDir(): string | undefined {
  const base = path.join(VIDEO_ROOT, 'node_modules', '@remotion');
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).find((d) => d.startsWith('compositor-'));
  return dir ? path.join(base, dir) : undefined;
}

function tool(name: 'ffmpeg' | 'ffprobe'): { cmd: string; env: NodeJS.ProcessEnv } {
  const which = spawnSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout.trim()) return { cmd: which.stdout.trim(), env: process.env };
  const dir = compositorDir();
  if (dir && existsSync(path.join(dir, name))) {
    return { cmd: path.join(dir, name), env: { ...process.env, LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') } };
  }
  throw new Error(`${name} not found (install ffmpeg or run npm --prefix video install)`);
}

export function ffmpeg(args: string[], opts: { capture?: boolean } = {}): Buffer {
  const { cmd, env } = tool('ffmpeg');
  return execFileSync(cmd, ['-hide_banner', '-loglevel', 'error', ...args], {
    env,
    maxBuffer: 256 * 1024 * 1024,
    stdio: opts.capture ? ['ignore', 'pipe', 'inherit'] : ['ignore', 'pipe', 'inherit'],
  });
}

/** Duration of an audio or video file in ms. */
export function probeDurationMs(file: string): number {
  const { cmd, env } = tool('ffprobe');
  const out = execFileSync(cmd, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { env, encoding: 'utf8' });
  const sec = Number.parseFloat(out.trim());
  if (!Number.isFinite(sec)) throw new Error('could not read duration of ' + file);
  return Math.round(sec * 1000);
}

export function probeVideo(file: string): { width: number; height: number; durationMs: number; fps: string; codec: string } {
  const { cmd, env } = tool('ffprobe');
  const out = execFileSync(
    cmd,
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,codec_name:format=duration', '-of', 'json', file],
    { env, encoding: 'utf8' },
  );
  const j = JSON.parse(out) as { streams: { width: number; height: number; r_frame_rate: string; codec_name: string }[]; format: { duration: string } };
  const s = j.streams[0];
  return { width: s.width, height: s.height, fps: s.r_frame_rate, codec: s.codec_name, durationMs: Math.round(Number.parseFloat(j.format.duration) * 1000) };
}

/**
 * Playwright writes variable-timing VP8 WebM. Re-encode to constant-frame-rate H.264 with a keyframe every
 * second so Remotion can seek precisely and quickly.
 */
export function normaliseRecording(input: string, output: string, fps: number) {
  ffmpeg(['-y', '-i', input, '-vf', `fps=${fps}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', String(fps), '-pix_fmt', 'yuv420p', '-an', output]);
}

/**
 * Find the first frame of the recorder's sync colour (#ff00ff) in the first seconds of the normalised video.
 * Returns its time in ms, or null when it is not found.
 */
export function findSyncFrameMs(file: string, fps: number, searchSeconds = 10): number | null {
  // Sample near the top-left corner: Chromium's first screencast frames can be smaller than the video and are
  // drawn top-left on grey, so the centre may never show the sync colour.
  const raw = ffmpeg(['-t', String(searchSeconds), '-i', file, '-vf', 'crop=16:16:8:8,scale=1:1:flags=area,format=rgb24', '-f', 'rawvideo', 'pipe:1'], {
    capture: true,
  });
  for (let i = 0; i + 2 < raw.length; i += 3) {
    const [r, g, b] = [raw[i], raw[i + 1], raw[i + 2]];
    if (r > 200 && g < 90 && b > 200) return Math.round(((i / 3) * 1000) / fps);
  }
  return null;
}

/** One exact frame at `ms` as PNG. */
export function extractStill(video: string, ms: number, out: string) {
  ffmpeg(['-y', '-ss', (ms / 1000).toFixed(3), '-i', video, '-frames:v', '1', out]);
}
