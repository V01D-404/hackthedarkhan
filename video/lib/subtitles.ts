// Subtitles from narration: cue splitting, timing from measured audio (or estimated reading time), SRT and WebVTT.
import type { Cue, NarrationLine } from './types';

export const lineText = (l: NarrationLine) => (typeof l === 'string' ? l : l.text);
/** What the TTS engine should say (respelling for acronyms, numbers, Latin names). */
export const lineSay = (l: NarrationLine) => (typeof l === 'string' ? l : (l.say ?? l.text));

/** Visible characters, ignoring repeated whitespace. */
export const visibleLength = (s: string) => s.replace(/\s+/g, ' ').trim().length;

/** Estimated speaking time for text with no audio yet: chars / cps, at least `minMs`. */
export function estimateSpeechMs(text: string, charsPerSecond = 14, minMs = 1200) {
  return Math.max(minMs, Math.round((visibleLength(text) / charsPerSecond) * 1000) + 250);
}

/** Wrap text into lines of at most `max` chars, breaking at spaces (a single long word stays whole). */
export function wrap(text: string, max: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= max) line += ' ' + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Split one narration line into cue texts of at most `maxLines` × `maxLineChars`, preferring sentence and
 * clause boundaries, and balance each cue's lines.
 */
export function splitCue(text: string, maxLineChars = 42, maxLines = 2): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = maxLineChars * maxLines;
  // Sentence pieces first, then clauses for long sentences, then words.
  const sentences = clean.match(/[^.!?…]+[.!?…]+["»”]?|[^.!?…]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [clean];
  const pieces: string[] = [];
  for (const s of sentences) {
    if (s.length <= limit) pieces.push(s);
    else {
      const clauses = s.split(/(?<=[,;:—])\s+/);
      let acc = '';
      for (const c of clauses) {
        if (!acc) acc = c;
        else if (acc.length + 1 + c.length <= limit) acc += ' ' + c;
        else {
          pieces.push(acc);
          acc = c;
        }
      }
      if (acc) pieces.push(acc);
    }
  }
  const cues: string[] = [];
  for (const p of pieces) {
    const lines = wrap(p, maxLineChars);
    for (let i = 0; i < lines.length; i += maxLines) cues.push(balance(lines.slice(i, i + maxLines).join(' '), maxLineChars, maxLines));
  }
  return cues;
}

/** Re-break a cue so its lines have similar lengths (nicer than a long line plus a dangling word). */
function balance(text: string, max: number, maxLines: number): string {
  if (maxLines < 2 || text.length <= max) return text;
  const words = text.split(' ');
  let best = wrap(text, max).join('\n');
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    if (a.length > max || b.length > max) continue;
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = a + '\n' + b;
    }
  }
  return best;
}

export interface SceneCueInput {
  lines: NarrationLine[];
  /** Output ms where the voice starts. */
  start: number;
  /** Measured audio length; when absent each cue gets its estimated reading time. */
  audioMs?: number;
  charsPerSecond?: number;
  maxLineChars?: number;
  maxLines?: number;
}

/** Cues for one scene. With audio, the audio length is shared by character count, so cues end with the voice. */
export function sceneCues(input: SceneCueInput): Cue[] {
  const cps = input.charsPerSecond ?? 14;
  const texts = input.lines.flatMap((l) => splitCue(lineText(l), input.maxLineChars ?? 42, input.maxLines ?? 2));
  if (!texts.length) return [];
  const cues: Cue[] = [];
  if (input.audioMs && input.audioMs > 0) {
    const total = texts.reduce((n, t) => n + visibleLength(t), 0) || 1;
    let at = input.start;
    for (const t of texts) {
      const len = (visibleLength(t) / total) * input.audioMs;
      cues.push({ start: Math.round(at), end: Math.round(at + len), text: t });
      at += len;
    }
  } else {
    let at = input.start;
    for (const t of texts) {
      const len = estimateSpeechMs(t, cps);
      cues.push({ start: at, end: at + len, text: t });
      at += len;
    }
  }
  return cues;
}

/** Total time the narration of a scene needs (audio when known, else the reading estimate). */
export function narrationMs(lines: NarrationLine[], audioMs: number | undefined, cps = 14, maxLineChars = 42, maxLines = 2) {
  if (audioMs && audioMs > 0) return audioMs;
  const cues = sceneCues({ lines, start: 0, charsPerSecond: cps, maxLineChars, maxLines });
  return cues.length ? cues[cues.length - 1].end : 0;
}

/** Sort, clamp overlaps (keep an 80 ms gap) and drop empty cues. */
export function normaliseCues(cues: Cue[], gapMs = 80): Cue[] {
  const sorted = cues.filter((c) => c.text.trim() && c.end > c.start).sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length - 1; i++) {
    const limit = sorted[i + 1].start - gapMs;
    if (sorted[i].end > limit) sorted[i] = { ...sorted[i], end: Math.max(sorted[i].start + 200, limit) };
  }
  return sorted;
}

export function formatTimestamp(ms: number, separator: ',' | '.') {
  const v = Math.max(0, Math.round(ms));
  const h = Math.floor(v / 3600000);
  const m = Math.floor((v % 3600000) / 60000);
  const s = Math.floor((v % 60000) / 1000);
  const r = v % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)}${separator}${p(r, 3)}`;
}

export function toSrt(cues: Cue[]) {
  return cues
    .map((c, i) => `${i + 1}\n${formatTimestamp(c.start, ',')} --> ${formatTimestamp(c.end, ',')}\n${c.text}\n`)
    .join('\n');
}

export function toVtt(cues: Cue[]) {
  return 'WEBVTT\n\n' + cues.map((c) => `${formatTimestamp(c.start, '.')} --> ${formatTimestamp(c.end, '.')}\n${c.text}\n`).join('\n');
}
