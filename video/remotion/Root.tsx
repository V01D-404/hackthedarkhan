import React from 'react';
import { Composition } from 'remotion';
import type { RenderProps } from '../lib/types';
import { Tutorial } from './Tutorial';

/** Studio placeholder: title cards only. Real renders pass full props from `render/render.ts`. */
const placeholder: RenderProps = {
  tutorial: 'placeholder',
  fps: 30,
  width: 1920,
  height: 1080,
  durationInFrames: 180,
  video: { src: 'screen.mp4', width: 1920, height: 1080 },
  segments: [
    { kind: 'card', which: 'intro', outStart: 0, outEnd: 3000 },
    { kind: 'card', which: 'outro', outStart: 3000, outEnd: 6000 },
  ],
  scenes: [],
  cssScale: 1,
  pointer: 'arrow',
  cursorStart: { x: 960, y: 540 },
  cursorMoves: [],
  clicks: [],
  zooms: [],
  cues: [{ start: 400, end: 2800, text: 'Жишээ хадмал' }],
  burnSubtitles: true,
  audio: [],
  cards: {
    intro: { index: '00', title: 'Жишээ заавар', subtitle: 'Зохиомол жишээ өгөгдөл — бодит хүн биш', notes: ['Бүртгэл одоогоор хаалттай'] },
    outro: { title: 'Дэлгэрэнгүй', subtitle: '/tutorials', notes: [] },
  },
  fonts: [],
};

export const Root: React.FC = () => (
  <Composition
    id="Tutorial"
    component={Tutorial as unknown as React.FC<Record<string, unknown>>}
    durationInFrames={placeholder.durationInFrames}
    fps={placeholder.fps}
    width={placeholder.width}
    height={placeholder.height}
    defaultProps={placeholder as unknown as Record<string, unknown>}
    calculateMetadata={({ props }) => {
      const p = props as unknown as RenderProps;
      return { durationInFrames: p.durationInFrames, fps: p.fps, width: p.width, height: p.height };
    }}
  />
);
