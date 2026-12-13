// THE single styling file for rendered tutorials. Colours are the existing HTD tokens from
// src/app/globals.css (no new branding). Change sizes, colours, fonts and timings here only; the components in
// this folder read everything from `theme`.
//
// Font files are copied by the render CLI from the app's own @fontsource packages (repo node_modules) into the
// render's public dir, so the video uses the same Inter / Fira Sans Extra Condensed as the site.

export const theme = {
  colors: {
    orange: '#f04416',
    orangeSoft: '#fbdccf',
    cream: '#f3e9d7',
    paper: '#fff9ed',
    charcoal: '#171717',
    charcoal2: '#24211e',
    onDark: '#f3e9d7',
    onDarkMuted: '#b5a99a',
    cobalt: '#0648ae',
    muted: '#665c50',
    line: '#d3c6b4',
  },
  fonts: {
    body: "'HTD Inter', Inter, 'DejaVu Sans', sans-serif",
    display: "'HTD Display', 'HTD Inter', 'DejaVu Sans', sans-serif",
  },
  /** Font faces the render CLI stages (relative to the repo root node_modules). */
  fontFiles: [
    { family: 'HTD Inter', weight: '100 900', pkg: '@fontsource-variable/inter/files', subsets: { latin: 'inter-latin-wght-normal.woff2', cyrillic: 'inter-cyrillic-wght-normal.woff2', 'cyrillic-ext': 'inter-cyrillic-ext-wght-normal.woff2' } },
    { family: 'HTD Display', weight: '800', pkg: '@fontsource/fira-sans-extra-condensed/files', subsets: { latin: 'fira-sans-extra-condensed-latin-800-normal.woff2', cyrillic: 'fira-sans-extra-condensed-cyrillic-800-normal.woff2', 'cyrillic-ext': 'fira-sans-extra-condensed-cyrillic-ext-800-normal.woff2' } },
  ],
  /** Frame around the screen recording (shows while zoomed out). */
  stage: { background: '#171717' },
  card: {
    background: '#f3e9d7',
    color: '#171717',
    accent: '#f04416',
    noteBackground: '#fff9ed',
    noteBorder: '#171717',
    /** Font sizes at 1920 px wide; portrait scales by width. */
    indexSize: 44,
    titleSize: 124,
    subtitleSize: 40,
    noteSize: 30,
    fadeMs: 350,
  },
  subtitles: {
    fontSize: 46,
    portraitFontSize: 50,
    color: '#fff9ed',
    background: 'rgba(23, 23, 23, 0.86)',
    /** Distance from the bottom edge, px. */
    bottom: 64,
    maxWidth: 1500,
    paddingX: 28,
    paddingY: 14,
    radius: 10,
    fadeMs: 120,
  },
  cursor: {
    /** Arrow height in px at 1 CSS px = 1 composition px. */
    size: 30,
    fill: '#171717',
    stroke: '#fff9ed',
    shadow: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))',
    touchSize: 22,
    touchFill: 'rgba(240, 68, 22, 0.55)',
    touchStroke: '#fff9ed',
  },
  ripple: { color: '#f04416', maxRadius: 34, strokeWidth: 4, durationMs: 650 },
};

export type Theme = typeof theme;
