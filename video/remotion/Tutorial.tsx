import React from 'react';
import { AbsoluteFill, Audio, continueRender, delayRender, Freeze, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { cursorAt, pressScale, ripplesAt } from '../lib/cursor';
import { outToSrc } from '../lib/segments';
import { project, zoomAt } from '../lib/zoom';
import type { RenderProps } from '../lib/types';
import { theme } from './theme';

const ms = (frame: number, fps: number) => (frame / fps) * 1000;
const frames = (t: number, fps: number) => Math.round((t / 1000) * fps);

/** Load the staged font files before any frame is captured (otherwise early frames use a fallback font). */
function useFonts(fonts: RenderProps['fonts']) {
  const [handle] = React.useState(() => (fonts.length ? delayRender('Loading fonts') : null));
  React.useEffect(() => {
    if (handle === null) return;
    Promise.all(
      fonts.map(async (f) => {
        const face = new FontFace(f.family, `url('${staticFile(f.src)}') format('woff2')`, { weight: f.weight, unicodeRange: f.unicodeRange });
        document.fonts.add(await face.load());
      }),
    )
      .catch((e) => console.warn('font load failed', e))
      .finally(() => continueRender(handle));
  }, [fonts, handle]);
}

function Screen({ p }: { p: RenderProps }) {
  const { fps } = useVideoConfig();
  const video = staticFile(p.video.src);
  const style: React.CSSProperties = { width: p.width, height: p.height, objectFit: 'contain' };
  return (
    <>
      {p.segments.map((s, i) => {
        if (s.kind === 'card') return null;
        const from = frames(s.outStart, fps);
        const duration = Math.max(1, frames(s.outEnd, fps) - from);
        return (
          <Sequence key={i} from={from} durationInFrames={duration} layout="none">
            {s.kind === 'play' ? (
              <OffthreadVideo src={video} trimBefore={frames(s.srcStart, fps)} playbackRate={s.rate} muted style={style} />
            ) : s.image ? (
              <Img src={staticFile(s.image)} style={style} />
            ) : (
              <Freeze frame={frames(s.srcAt, fps)}>
                <OffthreadVideo src={video} muted style={style} />
              </Freeze>
            )}
          </Sequence>
        );
      })}
    </>
  );
}

function Pointer({ p, t, src }: { p: RenderProps; t: number; src: number }) {
  const z = zoomAt(p.zooms, t);
  const raw = cursorAt(p.cursorMoves, p.cursorStart, src);
  const at = project(z, raw.x, raw.y);
  const unit = Math.max(1, p.cssScale * 0.75);
  const press = pressScale(p.clicks, t);
  const ripples = ripplesAt(p.clicks, t, theme.ripple.durationMs).map((r) => ({ ...r, ...project(z, r.x, r.y) }));
  const c = theme.cursor;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={p.width} height={p.height} style={{ position: 'absolute', inset: 0 }}>
        {ripples.map((r, i) => (
          <circle
            key={i}
            cx={r.x}
            cy={r.y}
            r={4 + theme.ripple.maxRadius * unit * r.progress}
            fill="none"
            stroke={theme.ripple.color}
            strokeWidth={theme.ripple.strokeWidth * unit}
            opacity={1 - r.progress}
          />
        ))}
      </svg>
      {p.pointer === 'touch' ? (
        <div
          style={{
            position: 'absolute',
            left: at.x - (c.touchSize * unit) / 2,
            top: at.y - (c.touchSize * unit) / 2,
            width: c.touchSize * unit,
            height: c.touchSize * unit,
            borderRadius: '50%',
            background: c.touchFill,
            border: `${2 * unit}px solid ${c.touchStroke}`,
            transform: `scale(${press})`,
          }}
        />
      ) : (
        <svg
          width={c.size * unit}
          height={c.size * unit}
          viewBox="0 0 24 24"
          style={{ position: 'absolute', left: at.x - 3 * unit, top: at.y - 2 * unit, filter: c.shadow, transform: `scale(${press})`, transformOrigin: '12% 8%' }}
        >
          <path d="M3 2 L3 20 L8 15.5 L11.5 22.5 L14.6 21 L11.2 14.2 L18 14.2 Z" fill={c.fill} stroke={c.stroke} strokeWidth={1.4} strokeLinejoin="round" />
        </svg>
      )}
    </AbsoluteFill>
  );
}

function Subtitles({ p, t }: { p: RenderProps; t: number }) {
  const cue = p.cues.find((c) => t >= c.start && t < c.end);
  if (!cue) return null;
  const s = theme.subtitles;
  const portrait = p.height > p.width;
  const opacity = Math.min(1, (t - cue.start) / s.fadeMs, (cue.end - t) / s.fadeMs);
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: portrait ? s.bottom * 2.2 : s.bottom }}>
      <div
        style={{
          maxWidth: Math.min(s.maxWidth, p.width - 80),
          padding: `${s.paddingY}px ${s.paddingX}px`,
          borderRadius: s.radius,
          background: s.background,
          color: s.color,
          fontFamily: theme.fonts.body,
          fontWeight: 600,
          fontSize: portrait ? s.portraitFontSize : s.fontSize,
          lineHeight: 1.3,
          textAlign: 'center',
          whiteSpace: 'pre-line',
          opacity,
        }}
      >
        {cue.text}
      </div>
    </AbsoluteFill>
  );
}

function Card({ p, which, start, end, t }: { p: RenderProps; which: 'intro' | 'outro'; start: number; end: number; t: number }) {
  const c = theme.card;
  const k = p.width / 1920;
  const portrait = p.height > p.width;
  const opacity = interpolate(t, [start, start + c.fadeMs, end - c.fadeMs, end], [which === 'intro' ? 1 : 0, 1, 1, which === 'outro' ? 1 : 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const card = which === 'intro' ? p.cards.intro : { ...p.cards.outro, index: '' };
  const scale = portrait ? 1.55 : 1;
  return (
    <AbsoluteFill style={{ background: c.background, color: c.color, opacity, fontFamily: theme.fonts.body }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 28 * k * scale, background: c.accent }} />
      <div style={{ position: 'absolute', left: 150 * k, right: 120 * k, top: portrait ? '30%' : 200 * k, display: 'flex', flexDirection: 'column', gap: 28 * k * scale }}>
        {card.index && <div style={{ color: c.accent, fontWeight: 700, fontSize: c.indexSize * k * scale, letterSpacing: '0.08em' }}>{card.index}</div>}
        <div style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: c.titleSize * k * scale, lineHeight: 1.02, textTransform: 'uppercase' }}>{card.title}</div>
        <div style={{ fontSize: c.subtitleSize * k * scale, lineHeight: 1.35, maxWidth: 1400 * k * scale, color: theme.colors.muted }}>{card.subtitle}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 * k * scale, marginTop: 24 * k * scale }}>
          {card.notes.map((n) => (
            <span key={n} style={{ fontSize: c.noteSize * k * scale, fontWeight: 600, padding: `${10 * k * scale}px ${18 * k * scale}px`, background: c.noteBackground, border: `${2 * k * scale}px solid ${c.noteBorder}` }}>
              {n}
            </span>
          ))}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 150 * k, bottom: 90 * k * scale, fontFamily: theme.fonts.display, fontWeight: 800, fontSize: 40 * k * scale, letterSpacing: '0.04em' }}>
        HACK THE DARKHAN
      </div>
    </AbsoluteFill>
  );
}

export const Tutorial: React.FC<RenderProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = ms(frame, fps);
  const src = outToSrc(p.segments, t);
  const z = zoomAt(p.zooms, t);
  useFonts(p.fonts);
  const cards = p.segments.filter((s): s is Extract<RenderProps['segments'][number], { kind: 'card' }> => s.kind === 'card');
  return (
    <AbsoluteFill style={{ background: theme.stage.background }}>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `scale(${z.scale}) translate(${-z.left}px, ${-z.top}px)` }}>
        <Screen p={p} />
      </AbsoluteFill>
      {src !== null && <Pointer p={p} t={t} src={src} />}
      {cards.map((c) =>
        t >= c.outStart && t < c.outEnd ? <Card key={c.which} p={p} which={c.which} start={c.outStart} end={c.outEnd} t={t} /> : null,
      )}
      {p.burnSubtitles && <Subtitles p={p} t={t} />}
      {p.audio.map((a) => (
        <Sequence key={a.src} from={frames(a.startMs, fps)} durationInFrames={Math.max(1, frames(a.durationMs, fps) + fps)} layout="none">
          <Audio src={staticFile(a.src)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
