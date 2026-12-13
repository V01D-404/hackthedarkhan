# Tutorial videos

Production pipeline for seven of the HTD 2027 tutorials in `src/features/tutorials/content.ts` (builder, mentor, team,
submit, organizer, judge, mcp; checkin, admin and sponsor have no video yet): record the real
app with synthetic data, add Mongolian narration, render with Remotion. Lives in its own package: nothing here is
part of the app build, and its dependencies stay out of the root `package.json`.

```
record/      Playwright recorder, synthetic seed, one script per tutorial, selectors.ts (all UI selectors)
config/      per-tutorial render config: scene ids, zoom targets, timing
narration/   <slug>.mn.json narration + README (style, pronunciation, voice)
tts/         ElevenLabs text-to-speech (dry run unless a key and a voice are given)
subtitles/   SRT/WebVTT without rendering
render/      prepare (normalise recording, sync, stills, audio, fonts) + Remotion render CLI
remotion/    composition; theme.ts is the only styling file
lib/         pure timing / zoom / cursor / subtitle math (unit-tested)
smoke/       end-to-end check against a static HTML page (no app needed)
out/         everything generated (gitignored): raw/*.webm, *.timeline.json, audio/, stage/, *.mp4, *.srt, *.vtt
```

Use Node 24 (`export PATH=/opt/node24/bin:$PATH`) and install once: `npm --prefix video ci`.
Playwright and Chromium come from the repo root.

## Runbook

1. **Disposable database** (never a shared or production one; the seed refuses non-loopback hosts):

   ```bash
   psql -h 127.0.0.1 -p 55583 -U agent -d template1 -c 'DROP DATABASE IF EXISTS htd_video WITH (FORCE)' -c 'CREATE DATABASE htd_video'
   export DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_video HTD_ENROLLMENT=local-test
   npm --prefix video run seed        # migrations + synthetic world (idempotent)
   ```

   Everything is synthetic: `@fixture.test` accounts, «Туршилт» names and schools, password `synthetic-demo-pass`.
   Owner `owner@fixture.test`, organizer, check-in volunteer, judges 1–3, mentors 1–2, 13 students, 4 teams,
   2 submitted projects and an open «Туршилт EXPO» round. Each take creates the fresh accounts it needs.

2. **Build and start the app** (the lead's step; same database and gates):

   ```bash
   NEXT_PUBLIC_HTD_2027=1 npm run build
   APP_URL=http://127.0.0.1:3338 HTD_OWNER_EMAIL=owner@fixture.test \
     node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3338
   ```

3. **Record** (one take per tutorial; the base must be a loopback URL):

   ```bash
   npm --prefix video run record -- --tutorial builder --base http://127.0.0.1:3338
   ```

   Writes `out/raw/builder.webm` (1920×1080, VP9) and `out/raw/builder.timeline.json` (scenes, cursor moves,
   clicks, typing, element boxes, ms from video start). Options: `--headed`, `--pace 0.5` (faster rehearsal),
   `--strict` (stop at the first missing element; default records on and lists warnings, exit code 2),
   `--preset phone` (390 px viewport rendered at 1080×1920) or `portrait`.
   Slugs: `builder mentor team submit organizer judge mcp`.

   Takes set the event phase they need (registration open, event live, registration closed for `mcp`; the organizer
   take switches to event live off camera before its check-in scene, because the code field only exists then).
   Background steps (an organizer admitting the builder, a second student accepting an invitation) run through
   the same server functions, off camera. Nothing is published, no MCP token is created and no invitation code
   is shown on camera. Team and organizer takes seat an extra synthetic mentor when every mentor already guides two
   teams; after ~15 takes of the team/organizer/mentor tutorials, recreate the database (20 mentor seats).

4. **Narrate** (optional; without audio the timing uses estimated reading speed):

   ```bash
   npm --prefix video run narrate -- --tutorial builder                      # dry run, no API call
   ELEVENLABS_API_KEY=… npm --prefix video run narrate -- --tutorial builder --voice <voice_id>
   ```

   See `narration/README.md`. A human recording works too: `out/audio/<slug>/<scene>.mp3`.

5. **Render**:

   ```bash
   npm --prefix video run render -- --tutorial builder        # → out/builder.mp4 + .srt + .vtt
   npm --prefix video run render -- --tutorial builder --frames 0-299 --scale 0.5   # quick preview
   ```

   Each scene lasts as long as its narration: when the voice is longer than the recorded action the picture holds
   (still frame), when shorter the action may speed up to `maxSpeed`. Subtitles are burned in and also written
   as SRT/WebVTT. `npm --prefix video run subtitles -- --tutorial builder` writes only the subtitle files
   (from the recording timeline if present, else from narration alone).

## Checks

```bash
npm --prefix video test             # timing/zoom/cursor/subtitle math + config ⇄ script ⇄ narration consistency
npm --prefix video run typecheck
npm --prefix video run smoke        # records smoke/fixture.html and renders out/smoke.mp4 (add -- --preset phone)
DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_video HTD_ENROLLMENT=local-test npm --prefix video run test:seed
```

`test:seed` needs an empty `htd_video` database and refuses any other name.

## Changing the look (Codex / design)

All styling is in `remotion/theme.ts`: colours (existing HTD tokens from `src/app/globals.css`), fonts (the app's
Inter and Fira Sans Extra Condensed, copied from root `node_modules/@fontsource*`), title cards, subtitle box,
cursor and click ripple. Card texts come from `content.ts` (`title`, `short`, `EXAMPLE_LABEL`, `CLOSED_NOTICE`).
Zoom and timing per scene live in `config/<slug>.json`:

```json
{ "id": "qr-ticket", "zoom": { "target": "mark:ticket", "maxScale": 2 }, "hold": "end", "maxSpeed": 1.5 }
```

Zoom targets: `click`, `click:N`, `label:<label passed to the recorder>`, `mark:<rec.mark name>` or a box
`{x,y,width,height}` in CSS px. `start`/`end`: `event`, `scene` or ms after the scene start.
Preview a staged render in Remotion Studio:
`cd video && npx remotion studio remotion/index.ts --public-dir out/stage/builder --props out/stage/builder/props.json`
(not exercised in this environment; the render CLI is the tested path).

## When the portal UI changes

Selectors live only in `record/selectors.ts`: `L` holds the exact Mongolian labels, `ui(page)` the locators
(roles and accessible names first, then the forms' `name=` attributes). Update them there, rehearse with
`--pace 0.5 --headed`, and read the warnings the recorder prints (every missing element is listed in the timeline).
If a scene is added or renamed in a script, update `config/<slug>.json` and `narration/<slug>.mn.json`;
`npm --prefix video test` checks that all three agree.

## Environment notes

- The recorder uses the preinstalled Chromium (`/opt/pw-browsers`, or `PW_EXECUTABLE_PATH`). If Playwright's
  pinned ffmpeg build is missing, `record/pw-env.ts` builds a private browsers dir under `out/.pw-browsers` that
  points at the system ffmpeg (needs libvpx). `npx playwright install ffmpeg` is the alternative.
- Rendering uses `chrome-headless-shell` from `/opt/pw-browsers` (or `REMOTION_BROWSER`), and ffmpeg/ffprobe from
  `PATH` (else Remotion's bundled binaries).
- The recording starts with a short magenta frame; the render finds it to line the timeline up with the video.
