# HACK THE DARKHAN — instructions for every agent

Read this first, then `HANDOFF.md` (current factual state). Do not repeat a broad repository audit.

## Project identity
- **HACK THE DARKHAN 2027**, initiated by **ZEVQORA** — an independent student team from Mongolia (not a registered company).
- Proposed: Darkhan, January 2027 winter break, one day (~12 h), fully onsite, no overnight, no online competition.
- Categories: Digital & AI · Invention & Engineering · Open Innovation (one winner each) + one Grand Prize. Teams ≤ 4.
- Founding team (public): Nero / Э.Баярбаясгалан (Founder & Executive Lead), Хүслэн (Technology Lead), Бат-Очир (Marketing Lead).
- Nothing is confirmed: date, venue (School No.31 arts hall is *potential*), sponsors (Unitel is *potential*), budgets
  (50/80/120 participants → 7.16/10.3/15.03m ₮ *proposals*), prizes, capacity, policies. Never present them as confirmed.
  Never invent sponsors, endorsements or approvals. Legal/consent texts stay DRAFT until the owner records approval.
- User-facing language: natural Mongolian first, English second (`useLang().t(mn, en)`; server messages `{ mn, en }`).

## Sources
- Repo: `V01D-404/hackthedarkhan`. Canonical facts: `_reference/HTD_HANDOFF/01_CONTEXT/MASTER_CONTEXT.md`; brand: `_reference/HTD_HANDOFF/04_BRAND/`.
- Drive data room and agent context folder are listed in `HANDOFF.md`. Never put credentials, real child data or private evidence there.

## Visual rules (owner brief 2026-12-01: premium frontend redesign)
- Palette: orange `#F04416`, off-white `#FAF9F7`, white, charcoal `#171717` + neutrals and three status colours
  (`src/app/globals.css`). No blue accent (the `cobalt` tokens are neutral aliases), no gradients, glass, neon or
  offset shadows. Soft radii (8–14 px), hairline borders, white `.surface` cards.
- Type: Inter for interface headings (`.h-page`, `.h-section`, `.h-card`), sentence case. The condensed display face is
  for the home hero, the ticket and the stage display only. No small uppercase label above every heading, no section
  numbers, no viewport-filling headlines.
- Less text: one short lede per page; details belong on the dedicated page. Keep rules, eligibility, safety and legal
  disclosures. Never add filler copy.
- The three-ray mark stays the signature: WebGL `SignalCanvas`/`SignalStage` (`src/components/signal/*`) assembles it
  in the home hero and poses it in each inner-page hero; `AssembleMark` (SVG/CSS) repeats the assembly at the end of
  a page. Section backgrounds sit under the fixed canvas; content needs `.z-over`; never put a transform on an
  ancestor of the canvas.
- One public navigation bar (links, sign-in, registration). The full-screen ray-burst menu exists below 1024 px only.
  The platform has one sidebar (desktop) or one scrolling tab row (mobile).
- Keep supplied brand PNGs in `public/brand` unaltered; no redrawn mascot or mark; the mascot appears sparingly.
  Keep `public/media/htd-intro.mp4` (login/register video panel: muted autoplay, pause/play, poster, saveData and
  reduced-motion fallbacks).
- Motion tokens only in `src/app/motion.css`, primitives in `src/components/motion/*`; animate opacity/transform/clip-path;
  no decorative motion inside operational forms. Language of motion: assembly, convergence, continuity (see
  `MOTION_SYSTEM.md`).
- Live pages show server data only (facts, tracks, programme, partners); unconfirmed date or venue reads as not announced.

## Architecture
- Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4, Drizzle + PostgreSQL (Supabase hosted, PGlite locally/tests).
- Two builds: **live** (default) and **demo** (frontend-only, fictional data). `*.live.ts(x)` files exist only in live.
  Live mode never falls back to fictional data.
- Writes: one registry `ACTIONS` in `src/server/actions.ts` (+ `src/server/actions-ops.ts` merged into it): roles + Zod +
  one transaction + audit. Caller ids come from the session, never the payload. Post-commit side effects use `after`.
- Reads: `src/server/view.ts` (core read model) and `src/server/view-ops.ts` (`/api/ops/{public|me|judge|crew|organizer}`),
  always role- and duty-scoped. Restricted data (`participant_sensitive`) only for organizers and crew with the matching duty.
- UI calls `act(A.someAction(...))` or `A.live(type, payload)` for live-only operations.
- AI: only `src/server/ai.ts` (official `@anthropic-ai/sdk`), quotas in `rate_limits`, no retries, works without a key.
  Tarvaga sends only curated public topics. Matching AI sees anonymous profiles and may only choose between valid partitions.
  Technical review: team consent, allow-listed + redacted repo slice, cached per revision/model/rubric, human verification.
- Schema change → edit `src/server/db/schema.ts`, `npm run db:generate`, commit SQL in `./drizzle`. Migrations are additive.
  Never reset/truncate a hosted database. After migrating Supabase run `ops/supabase-private.sql` (RLS + grants).

## Security rules
- The owner approved public **account creation after production email verification, recovery and abuse controls are verified**. The production env gate and the control-center approval must both be open. Event enrollment stays closed until the owner records approved policies, institutional arrangements, safeguarding and privacy requirements. Keep the gates independent.
- Privileged access requires verified email and a passed TOTP check. Bootstrap founders using the private, email-bound invitation and grant workflow in `HANDOFF.md`. The configured primary owner is protected from role removal, suspension and self-deletion. Audited database grants admit new staff without a redeploy. Staff permissions and duties are revoked with active sessions when changed.
- Uploaded evidence remains inaccessible pending a trusted isolated safety review. Normal app downloads never provide quarantined objects, including to administrators.
- No hidden admin URLs or client-side permission checks. Same-origin check on every mutating request; rate limits; Zod.
- Never print or commit secrets. Never collect real participant data during development; tests use synthetic fixtures.
- Minors: guardian e-consent link + independent organizer verification; pending consent holds no seat; never a
  "certified e-signature". No unmoderated adult–child messaging; Q&A is pre-moderated.

## Commands
`npm ci` · `npm run typecheck` · `npm run lint` · `npm run build:all` · `npm test`
(Playwright; set `PW_EXECUTABLE_PATH=/opt/pw-browsers/chromium` where Edge is absent) ·
`node scripts/qa-signal.mjs` (3D) · `node scripts/qa-platform.mjs <liveUrl>` (platform screens) ·
`npm run db:migrate` (uses `DATABASE_MIGRATION_URL`) · `npm run db:admin` (one-time first admin; refuses to promote an
existing account unless its own password matches and it is verified).

## Handoff requirements
At the end of every session update `HANDOFF.md`: date/time, start/end commit, branch + push status, completed work,
changed files, migrations, test results, screenshots, Supabase/Vercel status, env var **names** only, blockers,
unfinished work, next concrete action. Optionally add `docs/handoffs/YYYY-MM-DD.md`. Never deploy or promote without
explicit owner approval; never bypass provider approval mechanisms.
