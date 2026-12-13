# Narration (Mongolian)

One file per tutorial: `<slug>.mn.json`. Keys under `scenes` are the scene ids of the recording script
(`record/tutorials/<slug>.ts`, `rec.scene('…')`) plus `intro` and `outro` for the title cards.
`npm --prefix video test` fails when a scene has no narration, a key is unknown, or a file is missing.

```json
{ "tutorial": "builder", "language": "mn", "notes": "for the voice / TTS operator, not spoken",
  "scenes": { "intro": ["…", { "text": "Subtitle text", "say": "What the voice says" }], "sign-in": ["…"] } }
```

A line is either a string (shown and spoken the same) or `{ "text", "say" }`: `text` goes into the subtitles,
`say` is sent to the voice. Use `say` for Latin names, acronyms and numbers.

## Writing style

- Audience: students aged 13–18, their teachers, volunteers and staff. Plain, warm, everyday Mongolian.
- Short sentences, one action each. Say what to press, using the exact on-screen label in «…» in `text`.
- About 2–3 sentences per scene. A scene's picture freezes until its narration ends, so long text makes a slow video.
- Every tutorial says the data on screen is synthetic («зохиомол»). Student and mentor tutorials say registration
  is closed now and the video is for preparing in advance. Never promise dates, prizes or approvals.
- Never read out or show e-mail addresses, phone numbers, tickets, invitation codes or tokens.
- Do not change rules in narration: facts come from `src/features/tutorials/content.ts` and the official rules.

## Pronunciation (`say`)

| On screen | Say |
| --- | --- |
| HACK THE DARKHAN 2027 | Хак зэ Дархан, хоёр мянга хорин долоо |
| Builder | билдер |
| QR | кью ар |
| AI | эй ай (or «хиймэл оюун» in running text) |
| MCP / HTD | эм си пи / эйч ти ди |
| EXPO | экспо |
| booth | бүүт (or «лангуу») |
| Claude / ChatGPT | Клод / чат жи пи ти |
| Inspector, Connect, Transport, Streamable HTTP | инспектор, коннект, транспорт, стримэбл эйч ти ти пи |
| /api/mcp | апи, эм си пи |

Numbers in `say` are written out in words («арван хоёр», «хоёр мянга хорин долоо»).

## Voice

- One calm, friendly adult voice for all seven videos; moderate pace (the subtitle estimate assumes ~14 characters/s).
- Check a few scenes by ear before synthesising everything: Mongolian support differs between ElevenLabs models.
  The script defaults to `eleven_v3`; pass `--model` to try another, and `--language mn` only if the model
  accepts a language code.
- A human voice-over works too: record `<scene>.mp3` (or `.wav`/`.m4a`) per scene into `out/audio/<slug>/`.
  The render measures each file and fits the picture to it.

## Synthesising (paid API)

```bash
npm --prefix video run narrate -- --tutorial builder                 # dry run, prints text and character count
ELEVENLABS_API_KEY=… npm --prefix video run narrate -- --tutorial builder --voice <voice_id>
```

Only runs with both the key in the environment and `--voice`. Unchanged scenes are skipped (`manifest.json`);
`--scene <id>` redoes one scene, `--force` redoes all. All seven tutorials are about 7,500 characters together.
