# HACK THE DARKHAN — engineering handoff

## 2026-12-15 15:21 ULAT — rehearsed release bridge

The independent branch `v2/venue-cap-release-bridge` starts at strict release `7c2e80420ba1ea6ef875e8a33648f184f5877cd6`. The commit containing this entry is the bridge endpoint. Use `git show --stat HEAD` for the changed files. Both worktrees and their compiled portal builds are preserved on DESKTOP-Q897868. The strict local build ID is `TFRljkNhGaeQCQg7fXqAo`; the bridge local build ID is `YLZLsLbQPuDJzQ4qtNPQl`.

Lint, TypeScript and the live production build passed. The native PostgreSQL 17.12 rehearsal passed both compiled builds through 0032, 0033 and fallback traffic with the migrated database. It verified closed public intake and submission, a synthetic prior application, accurate operational capacities, database checks, and rejection of absent or weakened constraints. No production migration or deployment, Git push or screenshot. The original project's Vercel Production Branch and Root Directory still require verification. See [release sequence](docs/release-bridge-0033.md).


## 2026-12-15 14:56 ULAT — venue, student capacity and workspace access

Local branch `v2/venue-cap-workspace-feedback` starts at `1e632046366f9b15f66aefae8226b140c32a8999`. The commit containing this entry is the implementation endpoint. Use `git show --stat HEAD` for the complete file list.

Migration 0033 replaces the Darkhan capacity checks from 0022 and 0025, sets 100 seats and records the approved School No. 31 venue. School eligibility and enrollment gates remain independent. Updated readiness, public and tutorial text, and MCP facts. The login host returns denied document navigation to the workspace selector with localized feedback. Authorized navigation still issues its normal handoff.

The synthetic in-memory suite passed the 100th/101st boundary, readiness, school eligibility, concurrency and admission checks. The synthetic SSO handler and selector rendering test passed for allowed and denied roles, restricted API calls, invalid challenges, email and MFA. TypeScript and whitespace checks passed. No screenshot was taken.

Local only. GitHub reports release checks active, its push filter excludes this branch, and backend operations use schedule/manual triggers. Vercel Git context identifies the linked project and reports no custom environment for the branch. The exact branch is disabled in vercel.json. The connector omitted the current production branch and project root, and the desktop CLI requires sign-in. Verify those live settings before pushing. No hosted migration, deployment or production configuration change.


## 2026-12-13 21:11 ULAT · Integrated feature completion · PR #16

This entry supersedes the WIP and missing video notes below. The branch `codex/htd-production-polish` started at `74a40a3`. Merge `caa964f` has that first parent and Claude's exact `838e5dd46b4db2d4a7a15d10ec0baf16e9b4a3ea` as second parent. Code and media pushed through `321a947067bb7840c80cd499d3d84fe1aed5b9f9`. This handoff follows. Main remained `5c393c1`.

- The live portal uses Claude's final application, team, workspace, equipment, mentor, organizer, sponsor, attendance and judging components. The event visual layer, stage styles and opt-in sound cues are attached to these components. The obsolete score strip and step renderer were removed. Team cards consume the server ranking and reasons, show seats and support requests and cancellation. See src/features/event, src/app/event and scripts/test-darkhan-browser.ts. Server, API, shared library, video pipeline and migration trees match Claude's commit.
- Updated src/features/tutorials, tools/tutorials and public/media/tutorials. Ten interactive guides include seven 1080p quick videos, with one shared check-in, EXPO and judging film. Admin and sponsor have written guides. The token walkthrough is accompanied by written OAuth instructions. Existing ElevenLabs Ariunaa stems retained except the corrected points and lock narration. The editable archive and 108 local QA screenshots are in the workspace under HTD-integrated-editable.zip and HTD-integrated-QA.zip.
- Live, demo and NEXT_PUBLIC_HTD_2027=1 builds, TypeScript and ESLint passed. Playwright 143 passed, one intentional duplicate viewport skip. All ten disposable PostgreSQL suites passed including upgrades with existing rows, parallel admission and team limits, access, judging, operations, equipment, OAuth and MCP. The combined Chromium journey passed including real request and cancellation. Video typecheck, 23 tests, disposable seed and strict team recording passed. Checked 390, 768, 1440 and venue 1920. Verified 33 cues across seven MP4s in live and demo.
- Release remains blocked. No Supabase or Vercel access, deployment, production migration, public registration change or main merge. The repository disables Git deployments for this branch. Huslen must confirm the original database identity, backups, migration journal and restore procedure, apply the pending journal entries through 0032 (0030 and 0032 are reserved no-ops), and verify hosted access, auth, OAuth and deployment settings before release. Keep public intake closed pending institutional approval. Local checks cannot establish hosted state.
- For a branch rollback, revert the media commit and then revert the merge with first parent `git revert -m 1 caa964f` after reviewing subsequent work. The pre-integration tree is `74a40a3`. Leave hosted data intact.

## 2026-12-13 19:47 ULAT · Creative pass · draft PR #16

- Started from `299a014` on `codex/htd-production-polish`. Pushed the design and video work through `2a040c99334e7f40ade0aab2c8562f8105d4260e`. This handoff follows it. Draft PR #16 supersedes draft #15, closed unmerged. Main was `5c393c1`. Both working branches have Git previews disabled in vercel.json.
- Scope covers the existing UI and tutorials. No server, API, schema, migration, official document or budget changes in this pass. No Vercel or Supabase operations. Enrollment stayed closed outside disposable synthetic sessions. The existing integration candidate still ends at migration 0025. Keep the production hold and rollback instructions below.
- Event changes live in src/app/event and src/features/event. Keep the desk navigation, entry artwork, opt-in Web Audio cues and role styling. The original mark and mascot are unmodified. SignalEngine now uses stable spring substeps on slow frames and restores after a lost WebGL context. The results route still uses its existing publication and display filters. Mobile hero framing, reduced motion, step mode and the stage at 1920 × 1080 have local captures.
- Seven short guides under public/media/tutorials use real local browser interactions and stills from synthetic accounts. ElevenLabs v3, Ariunaa, eight speech segments, a combined check-in and judging lesson, original synthesized backing track and cues. No live account data, QR secrets or staff credentials. The guides are quick walkthroughs. Full instructions remain in the interactive pages. The MCP clip covers token handling only. No external OAuth client is demonstrated. Source and re-export instructions are in tools/tutorials and the separate editable archive.
- Node 24, local PostgreSQL 17 and Chromium. The event build with NEXT_PUBLIC_HTD_2027=1 and TypeScript passed, as did targeted ESLint. The existing synthetic browser journey exercised application, mentor, issuer token creation/use/revocation, attendance, EXPO, scoring, publication and roles. A separate synthetic user found a team and sent a request. The seven exported MP4s played at 1920 × 1080 with 33 total WebVTT cues and no horizontal overflow in the tested pages. Hero and stage checked at 390, 768, 1440 and 1920. QA captures and editable stems are in the workspace delivery archives. Final combined QA is outstanding.
- Do not merge a work in progress. Claude's feature branch at `3c8cbb5` was explicitly unfinished and still had reserved 0030 and 0032 SQL slots. Only its initial preview gate was integrated. A dry merge identified src/features/event/portal.tsx. Keep Claude's BuilderApplication, BuilderTeams, JudgeDesk, CheckinDesk and server-controlled workspace selector. Reapply the visual imports, shared navigation and sound hooks to those components. The workspace file HTD-visual-port.patch was checked against the six source files at that revision using a temporary index. Review against the actual finished commit before using it. Remove the obsolete scoring strip when the standard JudgeDesk takes over.
- Before release, refresh shots and copy for the new seven-step application, project fields, team discovery, scoring scales and final confirmation. Connect the venue-board styles to StageBoard. Verify the updated recording package and use the same voice. Rerun focused browser QA on the reviewed combined branch. Huslen must verify the original database, backup/restore, release checks and deployment behavior before any main merge. Roll back the creative changes by keeping main in place and reverting only the visual commits on the working branch. No database rollback is needed for these commits.

## 2026-12-13 • Feature-completion sprint (Claude Code) — branch `claude/htd-feature-completion`, not merged, not deployed

- **Base:** branched from Codex's `codex/htd-final-integration` head `299a014`, which contains PR #14 head `5b18320`. No Codex commit was rewritten or force-pushed. `vercel.json` disables Git deployments for this branch. Main and the live site are untouched. No hosted database, Supabase or Vercel setting was read or changed, and no migration ran outside disposable local PostgreSQL.
- **Registration:** still closed. `HTD_ENROLLMENT`, `publicIntakeOpen` and the institutional and safeguarding gates are unchanged. The under-18, school, quota, consent and guardian rules are the same in UI copy and in database defaults.

### Completed functionality (all server-enforced; the UI only mirrors it)
1. **Role workspaces.** Builder (`app.`), Mentor, Judge, Organizer (`org.`/`organization.`), Admin, Sponsor and Check-in each live on their own host. `login.` shows a workspace selector listing only the spaces the account actually holds (`src/server/darkhan-workspaces.ts`, `src/features/event/workspace-selector.tsx`).
   - The session is tagged with the host's space. `rolesFor` returns only that space, `allRolesFor` returns them all, and `can()` refuses permissions from another space.
   - On role hosts, the proxy returns 404 for legacy `/api/ops`, `/api/actions`, `/api/export` and `/api/admin`.
2. **Builder application.**
   - Seven steps: basics, skills, introduction, team preference, T-shirt size, rules, final review.
   - No project category at registration.
   - The 150-seat transactional capacity, ≤8 per school, school queue/waitlist, duplicate prevention and confirmed-seat ticket issuance are unchanged and re-tested.
3. **Teams** (migration 0026). Every write takes the `event_settings` lock.
   - Team discovery lists only students who opted in, and shows no contacts or schools.
   - Join requests, captain invitations, and the captain's recruiting profile.
   - Deterministic, skill-based recommendations that state their reasons.
   - Organizer-suggested teams: every member must accept, and one decline cancels the suggestion.
   - Moderated team channels:
     - access for members, the assigned mentor and organizers
     - report, hide and a one-hour mute
     - no direct messages
     - the client warns when a message looks like contact details
4. **Mentor auto-assignment.** One deterministic planner scores expertise against team needs, minus a workload penalty, with a ≤2-team cap.
   - The organizer previews the plan and applies it with a fingerprint; a stale plan gets 409.
   - Manual overrides and unassignment holds are kept.
   - The 20-mentor pool is capped by a DB trigger (`htd_rule: mentor_pool`).
5. **Hardware** (migration 0027).
   - Arduino inventory reservations with stock, cancellation and out-of-stock states.
   - 3D-printer time slots with no double booking.
   - Material pre-declaration for engineering teams.
   - DB triggers back all of this (`out_of_stock`, `slot_taken`), and it holds under concurrency.
6. **Submission and booths.**
   - The official required fields go in `os_projects.details`.
   - Booth IDs are stable and assigned automatically on first submission, only for submitted projects (1..n, no gaps from drafts). The DB refuses reassignment (`booth_fixed`).
   - One category change is allowed, with organizer approval, before the deadline.
   - The 16:15 freeze applies to drafts, submissions, reservations, declarations and approvals.
7. **Judging desk** (migration 0028).
   - Scope: each judge searches only their own assignments, by booth ID, project name or team name, on the server.
   - Scoring:
     - rubric points 20/25/15/25/15 with stepper, number and slider controls
     - drafts never count, and an incomplete score is not treated as zero
     - review, then "confirm and lock"; the lock is also enforced by a DB trigger
     - optional feedback, visible only to its author and to organizers
   - Conflicts:
     - judges declare them by category; organizers record them, including judges' schools, which are never shown
     - deterministic route planning keeps ≥3 judges per project, a panel of ≤5, no conflicts and balanced load
   - Ranking:
     - official tie order: student contribution → functionality → recorded decision
     - publication is refused while a tie that matters is unresolved
     - published rounds are immutable
8. **Results.**
   - EXPO and finalist selection: ≤2 per category.
   - Awards: grand 800k + 400k per category, one cash prize per team; the grand winner's category prize goes to the next team in that category.
   - **Live stage leaderboard** `/stage/leaderboard`. Before publication it shows progress counts only; after, finalists, awards and rankings. It never shows scores.
   - The event-mode live host root now points there.
9. **Organizer tasks** (migration 0029): assignee, priority 1–4, deadline, completion, soft delete. Staff see only the tasks assigned to them.
10. **Sponsor logos.** PNG/WebP/SVG upload, re-encoded and sanitised. Organizers approve or reject with a reason and set the order; only approved logos are shown publicly.
11. **Admin vs organizer.**
    - Admin holds `org.read`, `event.read` and `role.manage` only; operations belong to organizers.
    - Admin can publish rounds (`role.manage`) and has a read-only standings view.
    - Admin-only accounts cannot use protected MCP tools.
12. **Mobile QR check-in.**
    - Check-in, check-out and re-entry by camera or typed code.
    - States: invalid, not accepted, already in, already out.
    - A minor flag on exit, live counts and recent scans.
13. **Removed interfaces.**
    - Removed: finance/budget tabs and CSV exports, merch stock and redemption, crew meal and merch panels, and meal distribution. Their database tables were **not** dropped.
    - Kept: T-shirt size, allergies, guardian, safety and emergency information.
14. **Official content** (`docs/official-rules-2027.md`, from the Drive documents `02_Удирдамж` and `03_Оролцоо ёс зүй…`; personal contacts left out).
    - The builder Rules tab has the official rules digest; the Updates tab has the preparation checklist and bring list.
    - `/schedule` follows the §8 run of show (07:00–22:00), still marked as a proposal.
    - The ten role tutorials are rewritten for the new screens: builder, team, submit, mentor, check-in, judge, organizer, admin, sponsor, MCP.
    - Public copy now says 13 March 2027 (pending official permission), 15 hours and a seven-step application.
15. **MCP** (migration 0031).
    - The seven read-only tools and `/api/mcp` are unchanged.
    - New `/api/mcp/staff` uses OAuth 2.1:
      - authorization code with S256 PKCE only
      - RFC 9728 and RFC 8414 metadata, RFC 7591 dynamic client registration with limits and expiry, RFC 8707 resource binding, RFC 7009 revocation
      - opaque one-hour access tokens and rotating refresh tokens; reusing a refresh token revokes the grant
      - stored as hashes only
    - Consent page `/oauth/authorize` requires a verified, TOTP-confirmed staff account.
    - Staff authority is re-checked on every call. Removing a role or resetting TOTP cuts access at the next call.
    - The organizer «AI холболт (MCP)» tab lists connections, can revoke them, and gives connection steps for Claude, ChatGPT, Inspector and Claude Code. See `docs/mcp.md`.
16. **Tutorial production** (`video/`, its own `package.json`).
    - A Playwright recorder with synthetic accounts.
    - A Remotion render with cursor tracking, scene timing, zoom, SRT/VTT subtitles and audio sync.
    - Mongolian narration scripts for seven tutorials, matched to the real screens.
    - An ElevenLabs dry-run client; it only calls the API when given a key and a `--voice`, and it was never called.

### Changed files and components (186 files; 71 added and 58 modified outside `video/`, plus deletions; see `git diff --stat 299a014..HEAD`)
- **Migrations:** `drizzle/0026_teams_mentors.sql`, `0027_hardware_booths.sql`, `0028_judging_stage.sql`, `0029_org_ops.sql`, `0031_mcp_oauth.sql`. The two placeholders `0030_builder_access.sql` and `0032_content.sql` are `SELECT 1`, reserved and harmless. All are additive, with journal idx 26–32.
- **Schema:** `src/server/db/{teams,hardware,judging,orgops,access,oauth,content}-schema.ts`, re-exported from `schema-model.ts`.
- **Server:**
  - `darkhan-teams.ts`, `team-match.ts`, `darkhan-mentor-plan.ts`, `darkhan-team-chat.ts`
  - `darkhan-hardware.ts`
  - `darkhan-judging.ts`, `judging-rank.ts`, `judging-conflicts.ts`
  - `darkhan-tasks.ts`, `darkhan-sponsors.ts`
  - `access-spaces.ts`, `darkhan-host-guard.ts`, `darkhan-workspaces.ts`, `darkhan-checkin.ts`
  - `mcp/oauth.ts`
- **Shared server files edited:** `os-access.ts`, `os-judging.ts`, `os-projects.ts`, `os-chat.ts`, `darkhan-access.ts`, `darkhan-mentors.ts`, `darkhan-operations.ts`, `darkhan-view.ts`, `auth/session.ts`, `mcp/auth.ts`, `mcp/server.ts`, `mcp/facts.ts`, `proxy.live.ts`.
- **APIs:**
  - `/api/v2/darkhan/{teams,hardware,judging,orgops,access}`, `/api/mcp/staff`, `/api/mcp/oauth/{register,token,revoke,authorize,grants}`, `/.well-known/oauth-*`
  - pages `/oauth/authorize` and `/stage/leaderboard`
- **UI components** in `src/features/event/`. They hold logic and use existing tokens and classes, so a restyle needs no logic changes.
  - `workspace-selector`, `builder-application` (+ `builder-application-rules.ts`), `checkin-desk`
  - `teams` (BuilderTeams / OrgTeams / MentorTeams / TeamChannel)
  - `hardware` (HardwareApp / HardwareOrg / BoothBoard / ProjectSubmission / CategoryChange)
  - `judge-desk`, `judging-admin` (JudgingPanel), `stage-board`
  - `tasks`, `sponsor-logos`
  - `mcp-oauth`, `mcp-oauth-consent`
  - `official-guide` (+ plain module `src/lib/official-guide.ts`)
  - `portal.tsx` only mounts these components.
- **Removed UI:** `control-center.tsx` finance tab, `partners-finance.tsx`, merch, meal and finance panels and exports. `tests/e2e/walkthrough.spec.ts` now asserts that the merch button is absent.

### Migration instructions for Huslen (original production database only; not the new V2 project)
1. Take a verified backup of the original database and restore it once into a disposable copy. Run steps 2–5 there first.
2. Run `npm run db:preflight` with the existing migration connection (`DATABASE_MIGRATION_URL`, which must differ from the runtime URL). It runs read-only. Any hash or catalog mismatch must be investigated on the restored copy. Never insert journal rows to skip a migration.
3. Run `npm run db:migrate`. It applies 0025 (if not yet applied) through 0032 in order. Every new migration is additive (`IF NOT EXISTS`, new tables, columns and triggers, backfills from existing rows). Nothing is dropped. The finance, merch and meal tables stay.
4. Run `npm run db:permissions`. The 18 new tables are in `ops/supabase-private.sql`: RLS on, and no anon/authenticated/service_role access.
5. Verify:
   - `select count(*) from drizzle.__drizzle_migrations` returns 33.
   - Every table in `public` has `relrowsecurity`.
   - The event-mode health check returns 200.
6. Add the approved schools (organizer «Сургууль» tab), then grant the hosted founder roles per CLAUDE.md: emailed activation, TOTP, then explicit grants.
7. Keep `HTD_ENROLLMENT` closed. Set `HTD_PORTAL_ROUTING=1` and `NEXT_PUBLIC_HTD_2027=1` only for the cutover deployment. Before enabling routing, add DNS and Vercel domains for `login.`, `app.`, `mentor.`, `judge.`, `checkin.`, `org.`/`organization.`, `admin.`, `sponsor.` and `live.`.
- **No new environment variables.** OAuth and MCP use `APP_URL`. Cross-host SSO needs the existing cookie and SSO settings to be verified on the real domains.
- **Rollback:** before cutover, leave main and the current deployment alone. After a failed cutover:
  1. Close intake.
  2. Roll the app back to the last verified deployment.
  3. Keep the additive schema; it is backward-compatible with the old app, which ignores the new tables and columns.

### Actual test results (Node 24, local PostgreSQL 16, Chromium; synthetic data only)
- `npx tsc --noEmit`: 0 errors. `npm run lint`: clean. `npm run build:all`: pass. `NEXT_PUBLIC_HTD_2027=1 npm run build`: pass.
- Full Playwright (`npx playwright test`): **143 passed, 1 skipped** (the same duplicate sweep as before). This includes `language.spec.ts`, all 10 tutorials at 390 and 1440, the unit project (32) and the walkthrough.
- PostgreSQL suites, each on a freshly created database:

| Suite | Result | What it covers |
|---|---|---|
| `test-darkhan` | pass | |
| `test-darkhan-upgrade` | pass | |
| `test-legacy-upgrade` | pass | grants + RLS on all tables after 33 migrations |
| `test-mcp` | 21/21 | |
| `test-oauth` | 24/24 | expiry, refresh-reuse revocation, role and TOTP removal, audience mismatch, admin-only refusal |
| `test-orgops` | 7/7 | |
| `test-hardware` | pass | 10 parallel teams → booths 1–10, concurrent stock and slots |
| `test-access` | pass | 152 concurrent applications + duplicates, waitlist, school queue, check-in states |
| `test-teams` | 8/8 | 40-team race, 20-mentor pool, concurrent apply |
| `test-judging` | 16/16 | no scores leak at any stage phase |

- After migrating a fresh database: 33 journal rows, 123/123 public tables with RLS.
- `scripts/test-darkhan-browser.ts` against the event-mode build passed every step:
  - closed entry points and tutorial links
  - the 7-step application with keyboard and Back
  - organizer tasks
  - MCP tokens
  - review, QR, team, mentor, stock, camera + manual scan, check-out, re-entry
  - project → booth 1
  - three mobile judges → publication
  - sponsor, logo approval
  - admin PIN → separate Judge and Org workspaces
- Video pipeline: `npm --prefix video test` 23/23, typecheck clean, smoke render (1920×1080 and phone 1080×1920) in sync.
- **Tutorial recording against the event-mode build** (DB `htd_video`, `--strict`): all 7 scripts (builder, mentor, team, submit, organizer, judge, mcp) recorded with 0 missing elements.
  - Full renders, both without an audio track because no narration audio exists yet:
    - `video/out/builder.mp4`: 1920×1080, 125 s, sync offset 29 ms, 36 subtitle cues
    - `video/out/judge.mp4`: 960×540 preview, 84 s, sync offset −2 ms
  - Outputs are gitignored.
  - The other five recordings were `--pace 0.5` rehearsals and should be re-recorded at normal pace before rendering.
- **Not verified:**
  - Claude.ai or ChatGPT cloud connectors (they need a public HTTPS deployment)
  - real cross-subdomain cookies and DNS
  - real email delivery
  - hosted Supabase or Vercel
  - ElevenLabs audio
  - screen-reader passes on the new desks; their 390 px layouts are covered by the browser test

### Missing or partial functionality
- **Team suggestions and invites:** notices are in-app only, with no email. Category decisions send no notification.
- **Legacy code still present:** the `stock`/`claim` server operations and `desk().directory` in `darkhan-view.ts` are unused by the UI and harmless. Remove them after cutover.
- **MCP OAuth:**
  - On a workspace host, `/login` drops the `next` path, so OAuth consent may need a second "Connect" after signing in on `org.`.
  - Client ID Metadata Documents are not supported.
  - Open dynamic registration is capped at 200 active clients.
- **Judge feedback** is never shown to teams. If the owner wants that, it should go through organizer moderation.
- **Tutorial videos:** seven tutorials have recording, narration and render configs. Check-in, admin and sponsor have written tutorials only. No final narrated mp4 exists yet; that needs an ElevenLabs voice choice and API key.
- **Demo `TOUR_STEPS`** still mentions the demo crew merch feature, which is demo-only.

### Instructions for Codex (visual production)
- Restyle these components freely. Their logic is self-contained, and `portal.tsx` only mounts them:
  - `src/features/event/{workspace-selector,builder-application,teams,hardware,judge-desk,judging-admin,stage-board,checkin-desk,tasks,sponsor-logos,mcp-oauth,mcp-oauth-consent,official-guide}.tsx`
- Keep the following unchanged; tests depend on them:
  - The `name` attributes on inputs.
  - Button labels: «Ирц бүртгэх», «Гарсныг бүртгэх», «Камераар уншуулах», «Ноорог хадгалах», «Үнэлгээ шалгах», «Батлаад түгжих», «Хадгалах», «Хуваарилах», «Холболт цуцлах», and the 7-step headings.
  - The `#checkin-result` id.
  - The «Албан ёсны дүрмийн товч» and «Бэлтгэлийн шалгах хуудас» headings.
  - If you rename any of these, update `scripts/test-darkhan-browser.ts`, `video/record/selectors.ts` and `src/features/tutorials/content.ts` in the same commit.
- **Stage board** (`stage-board.tsx`) is the intended surface for premium motion and 3D:
  - It refreshes every 15 s and respects reduced motion.
  - It must never show scores; only names, categories and ranks.
- **Do not change:**
  - public-registration gates
  - fixed event rules
  - the server-side permission checks in `src/server/*`
- After a restyle, run the full suite above. The PostgreSQL scripts need a disposable local server on `127.0.0.1:55583` (see `scripts/test-darkhan.ts`).
- **Tutorial videos:**
  1. Restyle first.
  2. Run `video/README.md` (seed → `next start` → `record --strict` → `render`).
  3. Generate narration with an approved voice via `video/tts/elevenlabs.ts`.

### Remaining production blockers (owner / Huslen)
- **Approvals:** institutional permission (School No. 31 venue, date) and safeguarding approvals, which the owner must record. Registration stays closed until then.
- **Infrastructure:**
  - access to the original Supabase project and the original Vercel team, which were not accessible from this session
  - a verified backup and restore
  - `db:preflight` on the real journal
  - production email provider and abuse controls
- **Domains:** DNS and Vercel for all role subdomains, plus a cross-host SSO check on the real domains.
- **MCP:** a decision on whether to expose `/api/mcp/staff` publicly. If yes, test the Claude and ChatGPT connectors against the deployed URL. No public plugin or credential has been published.
- **Merge path:** review and merge into PR #15 → PR #14 → main, only after checking that main auto-deploys to the old production project.

## 2026-12-13 19:11 ULAT · Final integration · production hold

- Started at `8b87c28` on `codex/htd-final-integration`, identical to the launch candidate. Fast-forwarded through Claude's completed `5b18320`. Engineering commit `0fe7f1b0ff3081c8658bf7b85e5ebb098df32814` is pushed. This handoff follows it. Main remained at `5c393c1`. PR #6 infrastructure and event readiness are ancestors, and explicit portal roles and legacy redirects are already incorporated. No older layout, demo-only branch or preliminary portal implementation was merged.
- Original production infrastructure only. The earlier instructions to use a separate project are superseded. No provider writes, live migrations, traffic changes or enrollment changes. Vercel Git deployment for this integration branch is disabled in vercel.json. That setting leaves main deployments unchanged.
- `scripts/migration-preflight.ts` checks Drizzle hashes and timestamps plus the 0009–0011 catalog against `scripts/legacy-catalog.json` from PostgreSQL 17.12. Run `npm run db:preflight` with the existing verified migration connection before any cutover. It uses a read-only transaction. A mismatch requires investigation on a restored copy. Never insert journal rows to skip a migration. The event-mode health check now probes 0025 and the seeded limits.
- `scripts/test-legacy-upgrade.ts` recreated a journal through 0008 with 0009–0011 already installed. Both passes through 0025 retained the synthetic user and legacy receipt. All public application tables had RLS and runtime SELECT with no anon/authenticated DML. Checked audit deletion refusal and private bucket configuration using a local storage schema stand-in. The separate 0024 upgrade passed twice with retained data. Fresh disposable PostgreSQL only, using the same loopback URL as `scripts/test-darkhan.ts`. No hosted backup, restore, schema or grants were verified.
- In the event portal, signed-out applicants see the real intake gate and a guide for their role. Account creation remains separate. Organizers choose 3–5 independent scores per project within a five-judge panel. MCP rechecks staff authority per protected call, keeps active tokens visible, and excludes suspended/conflicted judges and inactive teams from coverage. `POST /api/mcp` uses staff bearer tokens. No OAuth or ChatGPT connection was verified.
- Local Node 24, Chromium and PostgreSQL 17.12. Typecheck, lint, live, demo and event-mode builds passed. The first Playwright run passed 136 tests with one duplicate sweep skipped. The event PostgreSQL suite passed 152 concurrent applications, all capacity limits, consent checks, QR, booths, awards and role isolation. All 21 MCP checks passed. Inspector listed seven read-only tools, reported closed registration and denied anonymous staff access. The compiled event browser test passed registration, mentor, organizer MCP issuance and revocation, QR, booth, judging, sponsor and staff access with synthetic sessions. The two closed entry points and eight tutorial routes passed at 390, 768, 1440 and 1920 pixels. Local captures under `qa/screens/closed-*` are ignored.
- Live health was HTTP 200. Public state reported INTERNAL_TESTING, account creation enabled and formal applications closed. Legacy interest requests are distinct from enrollment. Neither historical Supabase ref in this file was accessible, and the original Vercel team denied access. Confirm the actual production binding, restore capability, journal and runtime permissions, mail, MFA, cross-host SSO, storage and automatic deployment behavior before merging. No access to real participant records is needed for the catalog check.
- Rollback before cutover means leaving main and the original deployment untouched. If a future cutover fails, close intake, stop delivery, roll the app back to the last verified production deployment and retain both ledgers and the additive journal. Reconcile outstanding requests before re-enabling any intake. Keep institutional and consent approvals independent.

## 2026-12-13 • V2 final release candidate (Claude Code) — not merged, not deployed

- **Branch** `nero/festive-knuth-pproh4` (pushed). Started from `codex/htd-v2-launch-candidate` at `8b87c28` (baseline merge `387f665`). Nothing was discarded or rebuilt.
- **Fixed event rules, server + database (migration `0025_darkhan_event_rules`, additive).** These cover:
  - School eligibility and capacity:
    - approved-school list (`os_schools`, organizer tab «Сургууль»)
    - max 8 accepted students per school (queue order; the 9th is waitlisted; acceptance is refused with `school_limit`)
    - under-18 only (`builder_age`; DB constraint on new admissions)
    - 150 seats
  - Teams and mentors:
    - 40-team cap (`team_limit`, safe under concurrency)
    - max 2 teams per mentor (`mentor_limit`)
  - Check-in:
    - QR check-in **and check-out** with re-entry
    - every check-in, check-out and re-entry is audited
  - Judging:
    - three categories (digital / engineering / open) required at submission
    - fixed rubric 20/25/15/25/15 with at least 3 judges
    - EXPO round, then up to 2 finalists per category, then a final round
    - awards: one grand prize plus a best-per-category prize, with no duplicate cash award
    - the public results page shows finalists and awards only, never scores
  - Sponsors: sponsor view gains privacy-safe totals.
  - DB triggers raise `htd_rule: <code>` (SQLSTATE 23514), which `handle()` maps to HTTP 409.
- **MCP:**
  - Endpoint: `POST /api/mcp` (stateless Streamable HTTP, JSON). It refuses GET/DELETE (405), refuses cross-origin requests (403), and is rate limited at 120 requests/min per IP.
  - Seven read-only, schema-validated tools:
    - `get_event_info`, `get_registration_guide`, `get_schedule`, `get_rules`, `get_capacity_summary`
    - protected: `get_operations_summary` and `get_team_coverage_summary`
  - Protected tools need a staff bearer token. Tokens are `htdmcp_…`; only the sha256 hash is stored. Each token expires and can be revoked. Up to 5 per user, and only an organizer or admin with TOTP can hold one. Tokens are issued in the organizer tab «AI холболт (MCP)».
  - No child, guardian, contact or submission content is exposed.
  - See `docs/mcp.md` for Claude Code, Claude Desktop, ChatGPT and Inspector setup.
- **Tutorials (Mongolian, static, synthetic data):**
  - Routes: `/tutorials`, `/tutorials/{builder,mentor,team,submit,organizer,judge,mcp}`; `?step=N` gives step mode.
  - Every page carries the registration-closed notice; there is no sign-up CTA.
  - Footer link «Заавар» added.
  - Captures are in `qa/tutorials/` (synthetic, 390/1440).
- **Verification (Node 24, as in CI; Chromium 1243):**
  - Repo checks:
    - `npm run typecheck` ✓
    - `npm run lint` ✓
    - `npm run build:all` ✓
    - full `npx playwright test`: **136 passed, 1 skipped** (existing duplicate mobile overflow sweep). This includes the new tutorials spec and `live.spec.ts:147` at both widths, which failed on PR #13 CI and passed here.
  - V2 build and PostgreSQL 16 scripts:
    - `NEXT_PUBLIC_HTD_2027=1 npm run build` ✓
    - `scripts/test-darkhan.ts` ✓ (all rule sections, concurrency included)
    - `scripts/test-darkhan-upgrade.ts` ✓ (0024 with synthetic rows → 0025, replayed, rows retained, RLS on new tables)
    - `scripts/test-mcp.ts` ✓ (19/19)
    - `scripts/test-darkhan-browser.ts` ✓ (390px V2 journey incl. school select, adult refusal, category, check-out)
  - MCP Inspector CLI against `next start` (flag-on build, fresh local DB):
    - 7 tools listed, all `readOnlyHint`
    - public tools return DB-backed values
    - invalid enum is rejected by the schema
    - protected tools are denied anonymously and with a bad bearer
    - GET 405, cross-origin 403
    - The valid-token path is covered by `test-mcp` check 19.
  - Note: under Node 22, 5 PGlite unit tests fail to resolve `@/lib/demo/seed`. This reproduces identically at baseline `387f665` and passes on Node 24, so use Node 24.
- **Migration status:** `0025` is in the repo only. It has **not** been applied to any hosted database. Apply it only to the verified V2 project after a backup/restore check, with `npm run db:migrate` then `npm run db:permissions` (adds `os_schools`, `os_mcp_tokens`). After migrating, the organizer must add approved schools before hosted enrollment can open (empty list = closed).
- **Blockers (owner action):**
  - Supabase `bcnkunszbpbellicnbdl`: the connected account gets "permission denied", and only two other projects are visible (neither was touched).
  - Vercel `nero404/hackthedarkhan-v2`: 403 / team not found from this session.
  - The repo's Vercel Git integration deploys `main` to the **old production project** `hackthedarkhan` (team `xvslen1116-8521s-projects`). Merging to `main` would replace the current site, so this branch is not merged. Before any merge, either disconnect/ignore builds on the old project or point Git at the V2 project.
  - ChatGPT needs a public HTTPS URL. OAuth for MCP is not implemented (bearer only).
  - Written institutional, venue and safeguarding approvals are still outstanding. Enrollment stays closed (`HTD_ENROLLMENT` not `open`).
- **Env var names (no values):**
  - existing: `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `DATABASE_CA_CERT`, `HTD_DARKHAN_HANDOVER`, `HTD_ENROLLMENT`, `NEXT_PUBLIC_HTD_2027`, `APP_URL`, `EMAIL_FROM`, `RESEND_API_KEY`/`SMTP_*`
  - the MCP needs no new variables
- **Rollback:**
  - Code: revert the PR merge commit, or redeploy the previous Vercel deployment.
  - DB: `0025` is additive (new columns, tables, constraints and triggers; no data rewritten except clamping darkhan `school_limit` ≤ 8 and `team_limit` ≤ 40). To roll back without restore:
    - drop the triggers `htd_darkhan_*` and the function `htd_darkhan_rules()`
    - drop the constraints `darkhan_fixed_limits`, `darkhan_minor_builder`, `os_ticket_out_after_in` and the `os_projects` category check
    - leave the new nullable columns and tables in place
  - Restore from the pre-migration backup only if data was damaged.

## 2026-12-12 • V2 integration preflight (do not merge)

- Integration branch combines main `5c393c1` with V2 `477d9cb`. Retained main SQL/journal 0000–0011 byte-for-byte at SQL level and appended the 13 V2 SQL entries as 0012–0024; V2 timestamps are unchanged. Preserved both legacy tables and V2 policy/grant adjustments. Kept legacy SSO home, auth and verification redirects and precise role admission with the flag off, and V2 scoped admission with it on.
- Formal V2 uses `/event`. Management-only `/apply/reference` keeps pre-cutover edit/withdrawal available; the V2 flag rejects new anonymous POSTs. Prior requests do not carry over into formal enrollment.
- Local Node 24: npm ci, typecheck, lint, flag-off live/demo builds and 61 unit/API tests passed on the integrated code. Flag-on build and V2 PostgreSQL 17.12 API checks passed. Clean and synthetic legacy 0011 upgrades both had 25 exact migration hashes/timestamps and idempotent replay; six sensitive-table policies and old receipt retention passed. Real local HTTP verified the reference page, blocked new legacy submissions, and allowed updating and withdrawing a pre-cutover synthetic receipt. Browser E2E could not run because Chromium was unavailable; hosted preview and device testing remain outstanding.
- Verified read-only on production: journal contains only the nine exact main hashes/timestamps through 0008, yet the three following primary tables already exist. 0 legacy formal applications; 3 anonymous requests (no details read); V2 application table absent. Staging already has a different 20-row journal and V2 application table but lacks anonymous intake. Neither target is eligible for the assumed straight upgrade. Do not run the standard migration on either or blindly backfill the journal.
- Production deploy at main `5c393c1` is a Vercel rollback candidate; DB restore remains unverified. Next: verify backup and restore on an isolated clone, compare all 0009–0011 objects and grants to expected schemas, document a forward-only plan and preserve existing data, run isolated preview and approved cutover gates. GitHub upload was not approved by the connector; there is no remote integration branch or PR yet. No merge, production migration, DNS/env change, open enrollment, or external email.

## 2026-12-12 21:31 ULAT • V2 local candidate

- On `feat/event-platform-v2-readiness` from PR #6 `6d8352e28b189fdcfa055d450cc296405416e86e` through code commit `f1acba5b29b33c96cba17d917be690a66d4d592a`. Local only. No push, Supabase or Vercel access, deployment, DNS change, external delivery or live activation. Older notes below describe earlier work.
- See [Huslen’s release checklist](docs/darkhan-release.md) for entry points, environment flags, routing, restore and cutover steps. The existing landing now leads to one flagged application flow. Removed the obsolete proposal section. Main changes are in `src/app/event`, `staff`, `results`, V2 API routes, `src/features/event`, `src/server/darkhan-*`, existing OS modules, Drizzle schema, SQL 0020–0022 and `ops/supabase-private.sql`.
- Checks on disposable data passed. Typecheck, lint, full live and demo builds, `scripts/test-darkhan.ts` on native PostgreSQL, 0019 fixture upgrade through 0022 and permission replay twice for 11 new RLS tables. `scripts/test-darkhan-browser.ts` exercised a 390px Chromium learner, mentor, staff invite, judge and results journey with desktop operations, simulated staff MFA sessions, keyboard, synthetic video QR decoding and repeat manual entry. No screenshots added. 56 unit/API checks passed before final project, legacy entry and camera guard edits. A repeat started during a concurrent build timed out waiting on PGlite health. Rerun serially against the flag-off build because the legacy suite expects the old funnel. The entire legacy browser suite was not run.
- Keep closed. Verify restore, legacy roster reconciliation, written guardian and eligibility procedures, staff identity allowlists, rubric, policy and venue approvals, real device cameras, TLS subdomain handoffs, delivery and opt-out monitoring in isolated preview before a release decision. No hosted provider calls tested. Weather uses the official link. The frontend-only demo remains the legacy tour.

> Товч (MN): Бүртгэлийн бүрэн маягт, асран хамгаалагчийн цахим зөвшөөрөл + зохион байгуулагчийн баталгаажуулалт, эвентийн
> өдрийн баг бүрдүүлэлт, Claude-ийн техникийн дүгнэлт, шагнал/гэрчилгээ, удирдлагын төв, crew-ийн үүрэгт хандалт, тайзны
> дэлгэц, TOTP, урилгаар бүртгэл, мэдээлэл татах/устгах, хадгалах хугацааг хэрэгжүүлж, туршсан. Production нь хуучин
> хувилбар хэвээр (health 503); Vercel/Supabase-д эзэмшигчийн үйлдэл шаардлагатай (доор).

## Production release candidate

- Start commit `0a0632645de40085e1ab919f36fdbfaa729c87ad` on `nero/dazzling-fermi-knutp3`. Release branch `codex/htd-production-release` targets `main`. The Claude session below is historical.
- Accounts: the organizer control center now has searchable account status, verification and role filters, enrollment status, suspension/restoration and per-account audit history. Role and duty changes revoke existing sessions. Hosted ordinary staff are admitted by audited database grants and must pass TOTP. The primary owner controls administrator grants, and the configured owner account cannot be removed, suspended or self-deleted.
- Founder activation: hosted bootstrap passwords are disabled. The authorized operator can use `npm run db:founder-invite -- <email>` in the secure hosted CLI environment. Existing users receive a password-setting link; new users receive a time-limited, email-bound invitation. After the founder uses their link, verifies email and enrolls TOTP, the operator runs `npm run db:founder-grant -- <email>`. Grant the primary owner first. The command does not output codes or secrets. No invitations have been sent and no founding accounts have been provisioned on Supabase.
- Event controls: separate public account approval, application approval, existing lifecycle enrollment gate, matching, submissions, judging and results. Hosted enrollment requires the owner, confirmed date/venue and the approved policy version. The seven-step form shows the recorded approved policy texts. Guardian confirmation can be used once, with subsequent withdrawal still available before link expiry.
- Categories have immutable IDs, can be created, edited or archived, and remain available to historical records and awards. Equipment requests can be linked to a loan in Crew → Resources; linked requests show the loan/return status and notify their owners. Public schedule shows the published run of show; editing a row removes publication pending renewed approval. Founder portrait placeholders remain.
- Every submitted evidence object is quarantined by default, including evidence imported from an earlier schema. Nobody can download it through the app until an administrator records the result of a trusted isolated safety review. Rejected evidence is blocked. No scanner or isolated review service has been connected.
- Claude defaults verified with [Anthropic’s official model list](https://platform.claude.com/docs/en/models/overview). Haiku for Tarvaga and matching, Sonnet for review. No automatic fallback models. Daily request and conservative token reservations are persisted by function. Live AI has not been exercised because the owner supplies the key.
- Supabase `tctdrgyxyicaembagnzp`: Tokyo, healthy at the management API. All five applied Drizzle hashes match `0000`–`0004`, 36 application tables have RLS, and the existing 4 MB evidence bucket is private. The expected least-privilege runtime login exists. There were zero accounts. Backups/restore capability and runtime connectivity are unverified. Migrations `0005`–`0008` remain pending. A synthetic database at `0004` migrated to all nine migrations twice without duplicating the journal or losing a preexisting row.
- Vercel project environment configuration succeeded for URL, Supabase endpoint and bucket, owner/staff policy, closed registration/enrollment, MFA and disabled AI/model defaults. The existing production URL [hackthedarkhan.vercel.app](https://hackthedarkhan.vercel.app) still has the old deployment and health HTTP 503. Keep production and both gates closed while runtime configuration is pending.
- Production secrets still required: `DATABASE_URL`, `DATABASE_CA_CERT`, `SUPABASE_SECRET_KEY`, and a verified `EMAIL_FROM` plus `RESEND_API_KEY` or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`. `DATABASE_MIGRATION_URL` belongs in the secure migration environment only. The owner may add `ANTHROPIC_API_KEY` independently and change `AI_ENABLED` once budgets and provider behavior are checked. `HTD_CONSENT_VERSION` is required when approved event policies exist.
- Next owner action: verify a recoverable backup in Supabase, supply the separate migration connection with verified TLS, and enter the runtime and email secrets in Vercel. Use `npm run db:migrate` then `npm run db:permissions`. The permissions script touches only the 58 listed HTD tables, keeps the audit append-only and preserves the storage bucket. Verify a database-backed Release Candidate, private upload lifecycle and mail using controlled addresses before production promotion. Keep event enrollment closed. After email and rate limit checks, set the account-creation environment gate to `open`, then enable it in the owner’s control center.
- Engineering commit [`5e8045e`](https://github.com/V01D-404/hackthedarkhan/commit/5e8045ef4e5d12266cad558e1fc8a035c907f0a8). The release branch adds documentation and synthetic browser captures.
- Browser captures (synthetic only, 1440 and 390 px): [WebGL home](qa/release/home-1440.png) / [mobile](qa/release/home-390.png), [account management](qa/release/accounts-1440.png) / [mobile](qa/release/accounts-390.png), [playing intro](qa/release/video-1440.png) / [mobile](qa/release/video-390.png), [published schedule](qa/release/schedule-1440.png) / [mobile](qa/release/schedule-390.png), [builder](qa/release/builder-1440.png) / [mobile](qa/release/builder-390.png), [Tarvaga AI](qa/release/tarvaga-1440.png) / [mobile](qa/release/tarvaga-390.png). No browser errors or page-level overflow in the capture run.
- Synthetic permissions rehearsal: all 58 HTD policies installed on two runs, unrelated public table privileges preserved, anonymous reads denied, runtime writes allowed, audit deletes denied, evidence bucket private.
- Final validation on the release code: `npm run typecheck`, `npm run lint`, `npm run build:all`, and the full Chromium `npm test` run. **93 passed, 1 skipped** (duplicate mobile viewport sweep). Separate synthetic equipment smoke tested wrong-team refusal, linked lending and return status. The mobile menu navigation fix passed at both widths.
- [Draft PR #1 → main](https://github.com/V01D-404/hackthedarkhan/pull/1), [current release branch](https://github.com/V01D-404/hackthedarkhan/tree/codex/htd-production-release). Vercel built [preview commit `f18ecb9`](https://hackthedarkhan-2o8cb1to2-xvslen1116-8521s-projects.vercel.app/) on the existing project. The protected login page referenced the bundled MP4 and both returned HTTP 200. Preview health returned HTTP 503 with `reason: config`. The production domain is still on `066be00` with HTTP 503. Production storage, mail, founder activation and public signup await the provider setup above.
- Shared Google Drive agents folder: no authenticated write connection was available in this run. The historical Claude copy remains there.

## Session 2026-11-29 (Claude Code)
- **Start commit:** `167c548` (Codex `codex/htd-workshop`, fast-forwarded onto `nero/dazzling-fermi-knutp3`; nothing discarded).
- **Branch:** `nero/dazzling-fermi-knutp3` (pushed). Feature commits `58e932d` (backend) and `800a4eb` (screens + docs); this note is in the next commit.
- Rules for all agents now live in `AGENTS.md`; `CLAUDE.md` points there.

## What now works (verified by tests and in a browser)
- **Registration (7 steps)** `src/features/apply/live-apply.tsx`, `src/lib/registration.ts`: name/phone/age band; education,
  school/org, grade, province, travel (conditional transport/arrival/departure/guidance); skills, interests; category, team
  preference, team code, event-day matching opt-in; food, T-shirt size, restricted allergies/dietary/accessibility/comfort;
  emergency contact; guardian block for minors (name, relationship, phone, email, drop-off/pick-up); rules, privacy and
  cross-border notices (required), media and Expo permissions (optional, withdrawable). Progress, back navigation, validation,
  final review. Only non-sensitive answers autosave to the server draft (never localStorage).
- **Direct enrollment** `src/server/enrollment.ts`: one locked transaction checks lifecycle gate, verified email, approved
  policy version, total + category capacity, then issues exactly one ticket (idempotent). Restricted data is stored in
  `participant_sensitive`. Team code joins that team if same category + age cohort and not full.
- **Guardian consent:** link emailed to the guardian's own address → `/guardian` page (first name only, policy version, DRAFT
  label) → confirm or withdraw → organizer verifies independently (call-back or written form) → automatic enrollment if seats
  remain. Pending consent holds no seat. Withdrawal revokes ticket/registration and keeps the record. Not presented as an
  e-signature.
- **Event-day team formation** `src/lib/matching.ts` + `startMatching/respondMatch/moveMatchMember/finalizeMatching`: pool =
  checked in, not checked out, opted in, no team, not in an open suggestion. Hard constraints: same category, same age cohort,
  2–4 members, no duplicates (re-validated before insert). Deterministic scoring (skill coverage, experience balance,
  interests). Optional Claude ranking: one bounded batch, anonymous profiles, may only pick among engine-produced partitions.
  Each member accepts/declines; all accept → team created in the same transaction with a free table. Organizer console:
  pool, suggestions, answers, unmatched, manual moves (same cohort only), finalize/cancel.
- **Judging:** Claude-assisted technical review (`src/server/ai-review.ts`): team consent checkbox on the submission form,
  GitHub repo, organizer switch + daily budget; allow-listed files only (README/code/tests/manifests; denies .env, keys,
  lockfiles, binaries, build dirs), secrets/emails/phones redacted, repo text marked untrusted, nothing executed; structured
  observations (architecture, quality, completeness, functionality/testing evidence, defects, claimed vs demonstrated, file
  references, limitations, confidence) and suggested functionality/feasibility subscores only; cached per
  project revision + model + rubric version; a judge/organizer must verify with a note. Equivalent **human evidence checklist**
  for all project types. Awards: one per category + Grand Prize, only for projects whose scores are all locked.
  Certificates after publication (participation for checked-in people, winner certificates), public verification at
  `/certificates?code=…`, revocation.
- **Organizer control center** `/organizer/control`: team formation; guardian verification queue + stats (education, schools,
  province, sizes) + registrations + CSV; results/awards/publication/certificates; incidents, tables/seating, merch stock,
  run of show; sponsors (public only when approved AND published) + deliverables; school invitations; approved budget lines,
  expenses, funding (+CSV); moderated Q&A + reports + personal-data requests; event facts (confirmed flags), Teams/Discord
  links, AI switches/budgets/usage, staff duties, policy versions (draft → admin records owner approval), retention + legal
  hold + purge (admin), founder invitations (admin).
- **Crew** `/crew/ops`: duty-scoped (food → meal counts + allergies; merch → sizes + stock; safety → incidents + emergency
  contacts; check-in → minor handover plans + tables). Check-out of a minor requires recording who collected them.
- **Participant dashboard:** Tarvaga greeting with one next action, team code/table, event-day matching opt-in and suggestion
  review, certificates, Teams/Discord (Discord hidden for the under-13 band), optional consents. **Community Q&A**
  (`/builder/community`) is pre-moderated, anonymous when published, reportable. **Stage display** `/stage`.
- **Accounts:** TOTP two-step verification (setup with QR, login step, staff roles held back until passed in hosted mode or
  with `HTD_REQUIRE_MFA=1`); invite-only sign-up while public sign-up is closed (single-use, email-bound, expiring, hashed);
  JSON export; self-service deletion (becomes a reviewed request during/after the event or under legal hold; last admin
  protected); data requests. `npm run db:admin` no longer promotes an existing account unless its own password matches and
  it is verified.
- **Tarvaga AI** now uses the official SDK via `src/server/ai.ts`; same privacy rule (curated public topics only), DB quotas
  (configurable 100/day global, 10/day per caller), day cache for public topic answers, token aggregation, no retries.
- **Health:** `/api/health` returns a coarse `reason` (config | tls | auth | timeout | schema | unreachable). Hosted pool:
  max 2 connections, verified TLS with optional `DATABASE_CA_CERT`.

## Database migrations
- `drizzle/0005_platform_completion.sql` — **additive only** (new tables + nullable/defaulted columns; no drops/renames).
- `ops/supabase-private.sql` now loops over every table in `public` (RLS on, `anon/authenticated` revoked, `htd_runtime`
  DML via backend policy). Re-run it after each migration.

## Tests (this session, local, synthetic data only)
- `npm run typecheck` ✓ · `npm run lint` ✓ (0 problems) · `npm run build:all` ✓
- Playwright full suite: **90 passed, 1 skipped, 2 failed** on the first run — the 2 failures were the live browser journey
  driving the old 5-step form; after updating that test (and fixing a real bug it exposed: size/education errors were not
  shown client-side) the live + api projects re-ran: **40 passed, 1 skipped**.
- New: `tests/unit/platform-logic.spec.ts` (matching constraints/determinism, TOTP RFC 6238 vector, AI-review file filter +
  redaction, registration conditionals) and `tests/api/platform.spec.ts` (guardian flow + seat rules, restricted-data scoping,
  CSV safety, team formation + IDOR, AI review refusal without key, award locks, certificates, TOTP, invitations, Q&A
  moderation, export/deletion, retention gate, sponsor visibility).
- Run with `PW_EXECUTABLE_PATH=/opt/pw-browsers/chromium npm test` where Edge is not installed.

## Visual QA (real browser, local live server with fictional fixtures)
`node scripts/qa-platform.mjs http://localhost:3200 1440,390` — no horizontal overflow, no console errors (only the expected
410 on an invalid guardian link). Curated captures in `qa/platform/`: home (3D sculpture intact), login video (390),
builder dashboard, registration (390), populated team formation, populated stage, mobile suggestion card, people & consent,
settings, judge, crew duties, account, finance. Fixed during QA: stale "we don't ask phone/school" header, untranslated status
codes, tall mobile greeting banner, raw skill ids.

## Supabase (`tctdrgyxyicaembagnzp`, Tokyo)
- **Not verified this session:** the Supabase connector here has no permission on that project, so migration 0005 is **not
  applied** and RLS was not re-run. Owner/next agent: with the owner connection run `npm run db:migrate`
  (`DATABASE_MIGRATION_URL`), then `ops/supabase-private.sql`, then check advisors. Storage upload/download and backups/PITR
  remain unverified.

## Vercel
- `https://hackthedarkhan.vercel.app/api/health` → **503 `{"ok":false,"db":false}`** (old build; no `reason` field). The
  previous preview is behind Vercel Authentication. The Vercel connector needs re-authentication, so project settings and
  env vars were not read and **nothing was deployed or promoted**.
- Owner dashboard actions (Project → Settings → Environment Variables, Production): set `DATABASE_URL` (runtime role, pooler
  6543), `DATABASE_CA_CERT`, `APP_URL=https://hackthedarkhan.vercel.app`, `HTD_STAFF_EMAILS`, email provider vars,
  keep `HTD_ACCOUNT_CREATION=closed`, `HTD_ENROLLMENT=closed`, `AI_ENABLED=0` until ready. If the earlier automated approval
  rejection repeats, approve it in the dashboard yourself — agents must not bypass it. Then redeploy and read
  `/api/health` `reason`.

## Environment variable names (values never recorded here)
`DATABASE_URL` `DATABASE_MIGRATION_URL` `DATABASE_CA_CERT` `APP_URL` `SUPABASE_URL` `SUPABASE_SECRET_KEY`
`SUPABASE_STORAGE_BUCKET` `HTD_STAFF_EMAILS` `HTD_ACCOUNT_CREATION` `HTD_ENROLLMENT` `HTD_CONSENT_VERSION` `HTD_INVITES`
`HTD_REQUIRE_MFA` `HTD_HOSTED` `RESEND_API_KEY` `EMAIL_FROM` `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS`
`GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` `AI_ENABLED` `ANTHROPIC_API_KEY` `ANTHROPIC_MODEL` `ANTHROPIC_MATCHING_MODEL`
`ANTHROPIC_REVIEW_MODEL` `GITHUB_REVIEW_TOKEN` `ADMIN_EMAIL` `ADMIN_PASSWORD` (one-time bootstrap only).
Defaults: guide/matching `claude-haiku-5-5`, review `claude-opus-5-5` (server-side refusal fallback enabled for non-Haiku).

## Blockers (need the owner)
1. Supabase migration 0005 + RLS re-run (no connector permission here).
2. Vercel production env + redeploy (connector needs re-auth; provider approval must be done by the owner).
3. Approved rules/privacy/guardian policy texts recorded in the console, and `HTD_CONSENT_VERSION` set — hosted registration
   cannot open before this. Legal review, provider/processing-location approval, institutional permission.
4. Email provider (Resend domain or SMTP) — hosted sign-up and guardian links need real delivery.

## Unfinished / known gaps
- Malware scanning/quarantine for uploads is not implemented (type sniffing + size limits + private storage only).
- Categories can be renamed/re-capacitated but not added (ids are fixed enums across demo + live).
- Equipment request → lending is still a support request + crew loan, not one linked record.
- Live AI review/matching were not exercised against the real API (no key in this environment); the no-key paths are tested.
- Public `/schedule` page still shows the static proposed schedule; the managed run of show appears on `/stage` and dashboards.
- Founder photos: designed placeholders remain until approved photos are supplied.
- Drive: a copy of this handoff was added to the shared `agents` folder (no credentials or participant data).

## Next concrete action
Owner: re-authenticate Vercel and Supabase connectors (or run the steps above yourself) → apply migration 0005 + RLS →
set production env → redeploy → `curl /api/health` → create the first admin with `npm run db:admin` (one-time), enable
TOTP, add founders with **Control center → Settings → Private testing invitations**, add their emails to `HTD_STAFF_EMAILS`.


## 2026-11-30 — live-only hardening follow-up
- Starting release commit: `9f3a26d9194eebc4ed353cdabcd9065f8b629291` (draft PR #1). Changes are isolated in `codex/htd-live-only-hardening`; no merge or production activation.
- Hosted builds reject the demo/static flags. Legacy /demo links redirect to /workspace in live mode. Live public metadata, gallery labels, loading and outage messages no longer describe real data as demo. Public gallery uses published awards from the public operations API instead of demo leaderboard logic. Account creation is independently reachable when enabled.
- Local-only presentation code remains for historical regression tests; it is not an approved hosted build. Complete removal of shared demo modules is not part of this patch.
- A live browser regression test is added. Tests could not be executed in this session: local GitHub DNS unavailable; the prior handoff's 93 passes are not a result for this patch.
- Supabase project access denied for the HTD project; Vercel project access denied and team authorization link failed. No migrations, credential changes, invitations, deployment, or gate changes were performed. Existing production credentials and backup must be confirmed by the owner before release. Do not open enrollment without confirmed event and safeguarding policies.


## Live public information follow-up
- Based on main 5c50bae2f45114331a0db08f0162acae0140df94; preserves cinematic branding, intro, and existing server-authoritative participant workflows. Live public pages use DB track and published schedule/facts read models. Unpublished schedule has an empty state, not the sample agenda. About, FAQ, enrollment, judging, and submission copy no longer describes production as a demonstration. Local presentation regression routes remain isolated by the hosted build guard.
- Dedicated Supabase project zfjawalhpxcmnjbrvkjp: all 9 Drizzle migrations applied and recorded; 58/58 application tables RLS enabled, no read grants to public API roles, private project-evidence bucket 4 MB. Security advisor returned no findings. Runtime login and verified TLS connection remain required; no production mail/storage credentials or launch-gate activation in this patch.
- Added regression coverage; new commit's CI and production smoke tests must pass before release.
