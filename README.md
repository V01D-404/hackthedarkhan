# HACK THE DARKHAN 2027 — event platform

One codebase, two modes:

- **live** (default) — a real full-stack application: PostgreSQL, accounts with email verification and password
  recovery, server-side roles (applicant, builder, crew, judge, organizer, administrator), direct enrollment with transactional capacity and separate guardian verification, teams, QR tickets and check-in, project submissions with private uploads, human judging, an organizer
  control centre and an audited event lifecycle. **Public account creation and enrollment are closed by default.** Activation requires separate server configuration and an administrator lifecycle change.
- **demo** — the original frontend-only presentation (fictional data in the browser, works offline) for meetings.

Still true in both modes: January 2027 is a target; date, venue, sponsors, funding, capacity and age/consent rules
are **not confirmed** and are labelled as such. Consent texts are drafts and have not been legally reviewed.
See [HANDOFF.md](HANDOFF.md) for the verified infrastructure and release status.

**Site language:** Mongolian. Translation data remains available internally for existing contracts.

## Quick start (Windows PowerShell)

```powershell
npm ci
```

```powershell
npm run dev
```

Open http://localhost:3000. No database install is needed — an embedded PostgreSQL is created in `.data/`.
Local sign-in details (administrator and fictional test accounts) are in `.env.local`
(git-ignored; see `.env.example`). Test accounts: `organizer@`, `crew@`, `judge-01@`, `builder-k@` … `fixtures.htd.test`.

| Command | What it does |
|---|---|
| `npm run build` / `npm start` | live build / server |
| `npm run build:demo` / `npm run start:demo` | presentation build / server (no backend) |
| `npm run build:static` / `npm run serve:static` | offline static copy in `out/` on :4173 |
| `npm run build:all` then `npm test` | all tests: logic, backend API, live browser journeys, demo journeys |
| `npm run test:api` | backend integration tests only (needs `npm run build:all` first) |
| `npm run db:generate` / `db:migrate` / `db:admin` / `db:seed` | migrations and bootstrap for a real PostgreSQL server |

## Documentation

`ARCHITECTURE.md` · `DATABASE_SCHEMA.md` · `BACKEND_API.md` · `SECURITY.md` · `MOTION_SYSTEM.md` · `DEPLOYMENT.md` ·
`DESIGN_RATIONALE.md` · `DEMO_WALKTHROUGH.md` (presentation mode) · `DEMO_LIMITATIONS.md` (what is and is not done).

---

The sections below describe the **demo (presentation) mode** in detail. Where they say `npm run build` / `npm start`
for the demo, use `npm run build:demo` / `npm run start:demo`.

## Requirements

- Windows 10/11, **Node.js ≥ 20.9** (tested with Node 24.18, npm 11.16)
- No API keys, accounts or environment variables.

## Run locally (Windows PowerShell)

```powershell
npm ci
```

```powershell
npm run dev
```

Open http://localhost:3000 (or `npm run dev -- -p 3027`).

Production build + server:

```powershell
npm run build
```

```powershell
npm start
```

## Offline presentation (recommended for the meeting)

Builds a fully static copy into `out/` and serves it with a zero-dependency local server (no internet needed;
fonts and images are bundled locally):

```powershell
npm run build:static
```

```powershell
npm run serve:static
```

Open http://localhost:4173. After `build:static`, run `npm run build` again before using `npm start` or the tests
(both builds share the `.next` folder).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run build:static` / `npm run serve:static` | Static export to `out/` / offline server on :4173 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (flat config, `eslint-config-next` core-web-vitals + TypeScript) |
| `npm test` | Playwright: logic unit tests + every route + full walkthrough + language switch at 1440px and 390px |
| `npm run test:unit` | Only the pure logic tests |
| `npm run optimize:assets` | Re-creates the resized `.webp` copies of the brand PNGs (no recolor/crop) |

Playwright uses the **locally installed Microsoft Edge** (`channel: 'msedge'`), so no browser download is needed.
Use Chrome instead with `$env:PW_CHANNEL='chrome'; npm test`. Run `npm run build` before `npm test`.
Screenshots are written to `qa/screens/`.

## Routes

**Public site** (editorial, Mongolian-first)

| Route | Content |
|---|---|
| `/` | Hero (supplied mark + mascot), plan strip (proposed values), mission, 3 tracks, 6-step journey, proposed day, merch concepts, who may participate, approval status, FAQ, closing CTA |
| `/about` | Mission, why Darkhan (sourced figures), inclusion, pre-approval core team, `#proposal` (institutional ask + one-page proposal poster) |
| `/tracks` | Digital & AI · Invention & Engineering · Open Innovation, examples for non-coders, proposed seats, 100-point rubric |
| `/schedule` | Proposed 08:00–20:00 day, clearly "not confirmed" |
| `/projects` | Filterable gallery of fictional DEMO projects (team names only; scores hidden until the fictional publish action) |
| `/faq` | Accordion; each answer tagged decided / proposed / pending |

Every page, message and seed record is available in Mongolian and English (MN / EN switch).

**Platform demo** (persistent `DEMO / ТӨСЛИЙН КОНЦЕПЦ` strip, role switcher, reset)

| Route | Role | Key behaviour |
|---|---|---|
| `/demo` | Hub | Start Tour, 7 deep-linked steps with live completion, role entry cards, Reset with confirmation |
| `/apply` | Applicant | 4-step form, preset fictional profile, validation, back navigation, example consents, ticket + real QR |
| `/builder` | Builder | Readiness checklist, QR ticket, team, project, proposed schedule, sample notices, merch |
| `/builder/team` | Builder | Explainable same-age-band suggestions, invite / simulated accept-decline, max 4, age safeguard, create/join/leave |
| `/builder/submit` | Builder | Software / physical / hybrid, draft + submit, link required only for software, AI + prior-work disclosure, simulated deadline lock |
| `/crew/check-in` | Crew | Real QR of an opaque token, scan simulation + manual entry, duplicate rejection, merch, checkout, roster |
| `/crew/resources` | Crew | Equipment stock + loans/returns with condition, meal (lunch/dinner) fulfilment |
| `/judge` | Judge | Queue, evidence, conflict recusal, 5 criteria (30/25/20/15/10), computed total, human verification, explicit lock, AI simulation = 0 points |
| `/organizer` | Organizer | DEMO vs real (0) registrations, derived KPIs, category/affiliation/age mix, PENDING approval gates, judging table with audited unlock, participant table + filters, audit log, publish toggle, synthetic CSV |

## Languages (MN / EN)

- One bilingual text model in `src/lib/i18n/core.ts`: `L = { mn, en }`; `Text = string | L` (plain strings are text a presenter typed).
- `src/lib/i18n/lang.tsx`: `LangProvider`, `useLang()` → `t('Монгол', 'English')` or `t(text)`, and `<T mn en />` for server components.
- Pages are prerendered in Mongolian. A stored English choice is applied right after load; a tiny inline script hides the
  first frame (max 1.5 s) so there is no flash, and sets `<html lang>`.
- Seed content (teams, projects, judges, equipment, log) and every toast/log message from `transitions.ts` carry both languages,
  so switching mid-demo re-renders everything, including earlier toasts and the audit log.
- Example projects/team names are filled in the language that is active when you click them.
- `tests/e2e/language.spec.ts` checks persistence, `html[lang]`, an English apply → check-in flow, and that no Cyrillic text is
  left on any of the 15 routes while English is selected.

## Demo data, persistence and reset

- One typed, deterministic seed (`src/lib/demo/seed.ts`): 25 fictional "Builder B–Z" applicants, 5 teams,
  5 projects, 3 judges, equipment. The presenter's applicant **Builder A** (`HTD-DEMO-A7F2`) is created by `/apply`.
- All state lives in one React store (`src/lib/demo/store.tsx`) with pure transitions (`transitions.ts`) and
  derived selectors (`selectors.ts`). Every dashboard number is computed from that state.
- `localStorage` key `htd-demo-state`, schema version 5 (v5 = bilingual seed text and messages). Corrupted or outdated data is detected, removed and the
  seed is restored with a visible notice.
- **Reset**: “Demo сэргээх” in the top strip (any platform page) or on `/demo` → confirmation → identical seed.
- Same browser only. Other browsers/devices do not see the session (no sync is implied).

## Project structure

```
src/app/(public)/…          public pages + layout (header, footer)
src/app/(platform)/…        demo role routes + platform shell
src/components/brand/       mark, mascot, wordmark, concept labels (supplied rasters, never redrawn)
src/components/ui/          buttons, status tags, panels, stepper, dialog, toast, store gate
src/components/layout/      public header/footer, platform shell, tour bar
src/components/public/      editorial sections (tracks, journey, schedule, merch, FAQ)
src/features/…              apply, builder, team, submit, checkin, resources, judge, organizer, projects, ticket, demo
src/lib/demo/               types, config (facts + proposed values), seed, transitions, selectors, store
src/lib/i18n/               bilingual text model + language provider (MN / EN)
public/brand/               original PNGs + resized WebP copies
tests/unit, tests/e2e       Playwright tests
_reference/                 extracted handoff (read-only reference; excluded from build/lint)
```

## Deployment

Not deployed. Nothing was published. The app is Vercel-compatible (static pages) but deploying is a separate,
explicit decision: Vercel Hobby is for personal/non-commercial use, so for a partner/commercial pitch use the
offline build above or an appropriately licensed plan. See `DEMO_LIMITATIONS.md`.

## Further docs

- `DEMO_WALKTHROUGH.md` — exact 5-minute presenter clicks and expected responses
- `DESIGN_RATIONALE.md` — Gestalt-to-component map, hierarchy and branding decisions
- `DEMO_LIMITATIONS.md` — what is simulated, what is missing, what production would need
