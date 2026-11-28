# HACK THE DARKHAN — project instructions

Next.js 16 App Router + React 19 + TS strict + Tailwind 4. One codebase, two build targets (see `ARCHITECTURE.md`):
**live** (default; PostgreSQL via Drizzle, accounts, server-side roles) and **demo** (frontend-only presentation).
Canonical facts: `_reference/HTD_HANDOFF/01_CONTEXT/MASTER_CONTEXT.md`; brand: `_reference/HTD_HANDOFF/04_BRAND/`.

- Never deploy or push without explicit owner approval. Account creation is open by owner decision (2026-11-28):
  no access code, email verification required, Google Sign-In optional. The lifecycle (default `INTERNAL_TESTING`,
  administrators only) gates hackathon applications, which stay a separate organizer-reviewed workflow.
- Email goes through `src/server/email.ts` (SMTP or Resend). Never simulate delivery: with no provider the outbox row
  has transport `none` and the UI says nothing was delivered.
- Never present date/venue/sponsors/capacity/consent rules as confirmed; consent texts stay marked DRAFT.
- Keep supplied brand PNGs unaltered (`public/brand`); no redrawn mascot/mark.
- Server code lives in `src/server/**` and is imported by client code only with `import type`. API routes and
  account pages are `*.live.ts(x)` (they do not exist in the demo build).
- Every write = an action in `src/server/actions.ts` (roles + Zod + one transaction + audit). Every read =
  `src/server/view.ts` (role-scoped). Ids of the caller (user, judge, team) come from the session, never the payload.
- The UI calls `act(A.someAction(...))` (`src/lib/demo/actions.ts`): local transition in demo, server action in live.
  Live mode must never fall back to fictional data.
- Schema change → edit `src/server/db/schema.ts`, run `npm run db:generate`, commit the SQL in `./drizzle`.
- Values imported into server components must come from plain modules, not from `'use client'` files
  (they become client references — this broke the boot scripts once).
- Bilingual (MN default + EN): every visible string via `useLang().t('Монгол', 'English')` / `t(L)`; server messages
  are `{ mn, en }`. `tests/e2e/language.spec.ts` fails if Cyrillic remains on a demo route in English.
- Motion: tokens and keyframes only in `src/app/motion.css`, primitives in `src/components/motion/*`
  (`MOTION_SYSTEM.md`). Animate opacity/transform/clip-path only; hidden states only under `html.motion`.
- Public home = "THE FIRST SIGNAL": WebGL sculpture in `src/components/signal/*` (three.js, lazy). Section backgrounds sit under
  the fixed canvas, content needs `.z-over`; never put a transform on an ancestor of the canvas. Visual QA:
  `node scripts/qa-signal.mjs` (frames in `qa/screens/signal`).
- Checks: `npm run typecheck`, `npm run lint`, `npm run build:all`, then `npm test` (Playwright on local Edge;
  projects: unit, api, live-1440, live-390, desktop-1440, mobile-390; screenshots in `qa/screens`).
- Shell heredocs containing backticks/apostrophes have failed here; write scripts with the Write tool instead.
