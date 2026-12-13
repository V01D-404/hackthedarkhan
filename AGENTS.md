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

## Non-negotiable visual rules
- Keep the original 3D home ("THE FIRST SIGNAL"): WebGL/three.js `SignalCanvas`/`SignalStage` in `src/components/signal/*`,
  scroll storytelling, category exhibition, Converge/Reveal/Split/Wipe, original navigation and page transitions.
  Never flatten it into a static page. Section backgrounds sit under the fixed canvas; content needs `.z-over`;
  never put a transform on an ancestor of the canvas.
- Keep supplied brand PNGs in `public/brand` unaltered; no redrawn mascot or mark. Keep `public/media/htd-intro.mp4`
  (login/register video panel: muted autoplay, pause/play, poster, saveData and reduced-motion fallbacks).
- Motion tokens only in `src/app/motion.css`, primitives in `src/components/motion/*`; animate opacity/transform/clip-path;
  no decorative motion inside operational forms. Integrate features into the existing design — no generic SaaS redesign.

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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
