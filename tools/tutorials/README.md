# HTD tutorial edit project

The seven short Mongolian walkthroughs combine recorded actions and still frames from the local event build with synthetic sessions. The edit cuts between real screens and omits sign-in, private codes and sensitive fields. The longer interactive text covers additional steps and exceptions. The short cuts follow the integrated feature branch. The MCP clip covers personal tokens. The interactive guide also covers OAuth. Keep the public enrollment gate closed.

The downloadable source package contains the matching ElevenLabs audio stems and approved input frames. Use Node 24, FFmpeg with libx264, ffprobe and DejaVu Sans. In a separate local editing directory, place the scripts and narration file beside the stems. Install the render dependency there, outside the application.

```sh
npm install --no-save @napi-rs/canvas@1.2.1
node render.mjs .
```

To edit one guide, use `node render.mjs . builder`. Replace the name with mentor, team, submit, organizer, judge or mcp. The judge edit combines checkin and judge in two chapters. The mix uses original synthesized music and interface accents. The website sound switch is independent of native video controls.

- `source/mark.webp` is the unaltered derived brand mark. Frames are 1440 × 900 PNGs under `source/`. Use a three-digit sequence per action such as `builder-000.png`, `builder-001.png` and a fallback `builder-1440.png`. Use only synthetic accounts. Exclude tokens, passwords, invitation codes, private records and QR codes. Check every frame before export.
- `edit.mjs` sets chapter titles, cut points relative to each unmodified voice stem, focus points in source pixels, zoom factors and step names.
- `narration.json` has one sentence per shot. The recordings use ElevenLabs v3 and Ariunaa. If changing the narration, update the audio stem and timing together. Never include credentials in the project.
- `render.mjs` produces a branded 1920 × 1080, 24 fps H.264 MP4 with AAC audio and timed SRT. Verify captions, audibility and every screen before copying to the app.
- From the repository root, run `node tools/tutorials/publish-local.mjs /path/to/edit-folder` to copy the approved exports and generate local WebVTT tracks and WebP poster frames. This command has no deployment step.
