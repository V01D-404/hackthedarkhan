# Motion system

One vocabulary for the whole product. CSS-first: `src/app/motion.css` holds tokens and every animation;
`src/components/motion/reveal.tsx` holds thin React primitives that only toggle a data attribute or a CSS variable.
No animation library is used — IntersectionObserver, CSS transitions/keyframes and CSS scroll timelines cover it.

## Rules

1. Animate **opacity, transform, clip-path** only (compositor-friendly). No animated layout, blur or big shadows.
2. Hidden "before" states exist only under `html.motion`. A boot script adds that class when JavaScript runs and the
   user has not asked for reduced motion — so content is readable with JS off or `prefers-reduced-motion`.
3. Motion gives feedback or direction; it never blocks input, delays navigation or hijacks scrolling.
4. Public site = expressive (long, staged reveals). Platform = restrained (≤ 400 ms, small distances).

## Tokens

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | entrances, reveals |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | wipes, menu, route bar |
| `--ease-spring` | `cubic-bezier(.34,1.56,.64,1)` | small confirmations |
| `--dur-instant` / `fast` / `base` / `slow` / `epic` | 110 / 200 / 380 / 760 / 1100 ms | press · micro · panels & page enter · editorial reveals · hero |
| `--stagger` | 70 ms | list children |

## Primitives

| Primitive | What it does | Used for |
|---|---|---|
| `<Reveal delay stagger y>` | fade + rise when scrolled into view; `stagger` animates children in sequence | sections, lists, cards |
| `<Split lines by="line\|word">` | text rises from behind a mask, line by line or word by word; full text stays in `aria-label` | hero headline, section titles |
| `<Wipe>` | clip-path curtain + slow scale settle | images, merch grid |
| `<Marquee seconds>` | endless ticker, pauses on hover/focus, duplicate hidden from assistive tech | brand ticker |
| `<PointerParallax>` + `.depth` | pointer-driven layer drift (fine pointers only, rAF-throttled) | hero poster layers |
| `.parallax`, `.draw-x`, `.ink-word`, `.scroll-progress` | CSS scroll timelines (static where unsupported) | manifesto words, reading progress |
| `<PageEnter>` + `<RouteBar>` | content eases in after navigation; a thin line sweeps on route change | every page, public and platform |
| `<Num value>` | a number ticks when it changes | dashboard metrics |
| `.nav-pill` | one indicator slides to the hovered/active link | desktop navigation |
| `.menu-sheet` / `.menu-item` / `.burger` | curtain wipe, staggered links, morphing icon | mobile navigation |
| `.btn` states, `[data-busy]`, `.link-underline`, `.anim-shake`, `.anim-stamp`, `.anim-row`, `.skeleton`, dialog/accordion keyframes | micro-interactions and feedback | forms, check-in result, tables, loading |
| `.track-row`, `.nav-item` | colour flood on hover/focus; sliding active marker | track list, sidebar |

## Choreography

- **Hero** (≈1.4 s, non-blocking): eyebrow fades → `HACK THE` / `DARKHAN` rise (120 ms apart) → poster lands with a
  tilt → mark pops, mascot floats → tagline lines → facts → buttons. Everything is interactive from the first frame.
- **Navigation**: desktop indicator follows hover and rests on the active page; mobile sheet wipes down, links rise
  55 ms apart, Esc closes, focus moves in and returns to the button, the page behind does not scroll.
- **Platform**: page enter 380 ms, sidebar marker slides, check-in result "stamps", progress bars scale, lists row-in.

## Accessibility and performance

`prefers-reduced-motion` disables the system (no `motion` class + a global duration override). Keyboard focus is
never animated away. No custom cursor. Scroll-linked effects are CSS-driven (no scroll listeners).
Verified by `tests/live`: hero reaches its resting transform, mobile menu keyboard behaviour, reduced-motion mode,
no console errors, no horizontal overflow 360–1920 px. Frame-rate profiling on low-end devices was **not** done.

## Phase 3 — THE FIRST SIGNAL (public experience)

Signature language: **assembly · separation · convergence · expansion · soft settling**, all built from the
three rays of the supplied mark (`src/components/signal/petal.ts` is the single source of the ray shape).

| Piece | File | What it does |
|---|---|---|
| Sculpture engine | `components/signal/engine.ts` (three.js, lazy chunk) | Three matte rays on one fixed canvas. Springs for position/scale, damped slerp for rotation, damped pointer tilt, VSM soft shadow on a shadow-catcher "wall". Renders only while on screen and while the tab is visible; adaptive pixel ratio, then shadows off, when frames are slow; full GPU disposal on unmount. |
| Stages | `<SignalStage pose>` → `[data-signal]` | DOM rectangles the sculpture travels between as the page scrolls (no scroll hijacking). Poses: `mark` (assembled), `frame` (rays frame the pinned sentence), `row` (one ray per track, selected one steps forward and takes the track colour), `peek` (behind the images), `path` (pointing forward). |
| Layering | `.signal-canvas` (z 1), `.z-over` (z 2) | Section backgrounds lie under the canvas, content marked `.z-over` above it — the first headline line passes behind the rays, the second in front. |
| Opening | engine + `<Converge>` | Once per visit, only at the top of the page: rays fly in from outside the frame (released 110 ms apart) and settle by about 1.5 s while the headline letters converge under an opening mask. Navigation and the CTA are usable from the first frame; nothing waits for WebGL. |
| Menu | `layout/public-header.tsx`, `.site-menu`, `<RayBurst origin="tr">`, `<MiniSculpture>` | Three rays burst from the trigger corner and become the surface; items follow; the small mark re-poses for the hovered destination. Esc, focus trap, focus return, scroll position kept. |
| Page transition | `motion/page-transition.tsx`, `<RayBurst>` | Rays cover from the bottom-left corner while the real Next.js navigation runs, then travel on. Reveal waits only for the later of route commit and a 500 ms cover; back/forward has no cover; a stuck navigation uncovers after 1.8 s. Public routes only. |
| Fallback | `.signal-fallback` | Without motion, without JS or without WebGL the stages show the supplied mark image (unaltered) and flat SVG rays. |

Durations: micro 110–200 ms · interface 380 ms · menu / transition 440–640 ms · opening ≈ 1.5 s.

Measured (`node scripts/qa-signal.mjs`, Edge on this machine, Intel Iris Xe, 1440×900): 91 frames/s during the idle
hero. Frames of the opening, every scroll scene at 1440/768/390 px, menu, transition and reduced-motion mode were
captured to `qa/screens/signal/` and inspected. **Not measured:** phones and low-end GPUs, Safari, Firefox.

### Inner pages (about, tracks, schedule, faq)

Shared pieces live in `src/components/public/page-kit.tsx`: `PageHero` (index, one oversized headline that rises
word by word, lede, the page's own stage), `SceneHead`, `NextPage` (dark closing band where the rays reassemble
and point to the next page), `DayRibbon`, and `COVER` (an opaque section that lies above the canvas).

| Page | Hero pose | What the sculpture does |
| --- | --- | --- |
| `/about` | `mark` | Assembled beside the headline; middle sections cover the canvas; returns in the closing band. |
| `/tracks` | `row` | Stands beside every track chapter (sticky column on desktop, above the text on small screens); the chapter crossing the middle of the screen selects its ray through an IntersectionObserver. |
| `/schedule` | `path` | Three rays in a line above the headline; each schedule row has a bar as long as the block lasts. |
| `/faq` | `frame` | Rays frame the right half of the hero; the list filters by status. |

`<SignalCanvas anchored />` (about, schedule, faq) renders only while one of the two stages the sculpture rests on
is near the viewport, and clears the canvas otherwise, so reading a long covered section costs no GPU time.
Visual QA: `node scripts/qa-pages.mjs [baseUrl] [pages] [widths]` → `qa/screens/pages/`;
`node scripts/qa-sheet.mjs <prefix> <out.png>` builds a contact sheet. Captured and inspected at
360/390/768/1024/1440/1920 px: no console errors, no horizontal overflow.

## Platform redesign (2026-12)

One language: **assembly, convergence, continuity**. Not everything slides up and fades in.

| Piece | Where | How |
|---|---|---|
| Brand assembly | home hero | WebGL rays grow from the shared tip and fan open (`engine.ts`); two hairline rings settle around it (`.hero-ring`); the headline rises line by line (`Split`). Registration is clickable from the first frame. |
| Assembly, again | closing band of every public page, home call to action | `AssembleMark`: three SVG rays fly in and fan into the mark when scrolled into view (`.assemble`, CSS only). |
| Navigation indicator | public bar | one 2 px line on the bar's edge slides to the hovered or current link (`.nav-pill`). |
| Menu | below 1024 px | three rays burst from the trigger corner and become the surface; links arrive in order; the mini mark re-poses per destination. Esc, focus trap and focus return are unchanged. |
| Sidebar marker | platform | one element slides between pages (`.side-marker`), measured with a ResizeObserver. |
| Tabs | control center | the underline grows from the left on the selected tab. |
| Steps | home | nodes joined by a line that draws from first to last (`.step-line.grow-x`). |
| Timeline | programme | one continuous line with a node per row (`.timeline`). |
| Cards | tracks, workspace | 3 px lift and a stronger hairline on hover (`.card-lift`); no shadow. |
| Accordion | FAQ | plus turns into minus (`.acc-mark`); the answer opens with a short wipe. |
| Form feedback | all forms | an invalid field settles with a short nudge (`.input[aria-invalid]`); busy buttons keep their stripe. |
| Loading | everywhere | `.skeleton` shimmer in the shape of the content; never a blocking loader. |

Removed: the dark status strip, the scroll-progress line, offset "sticker" shadows on buttons and cards, the
viewport-high scroll scenes and oversized headlines on the live home and inner pages.
