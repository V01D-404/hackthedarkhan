# HACK THE DARKHAN — engineering handoff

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


## 2026-12-01 — premium frontend redesign (Claude Code)
- Owner brief: redesign the whole frontend (less text, clearer hierarchy, one motion language), keep every backend rule.
  Start commit `60d5ca6` on `ui/clean-hackathon-platform-20261201`. Frontend only: no change under `src/server`,
  `src/app/api`, `drizzle`, `ops`, env handling, auth logic or role checks. No migration.
- Design system (`src/app/globals.css`): orange `#F04416`, off-white `#FAF9F7`, white, charcoal `#171717`; the blue
  accent is gone (`cobalt` tokens are neutral aliases); radii 8–14 px; `.surface`, `.wrap`, `.h-page`, `.h-section`,
  `.h-card`; pills for status; no paper grain, no offset shadows. Rules are in `AGENTS.md` → Visual rules.
- Public: one navigation bar (links, sign-in, registration); the ray-burst menu below 1024 px only; minimal footer.
  Live home rebuilt in eight short sections (`src/features/landing/live-home-page.tsx`); facts, tracks, programme and
  partners come from `/api/ops/public` and `/api/state` (`published-event.tsx`). About, Tracks, Schedule, FAQ
  (compact accordion) and Projects use one compact page hero (`components/public/page-kit.tsx`). The proposal poster,
  budget figure, Darkhan statistics and status counters are no longer on the public pages.
- Accounts: sign-in, sign-up, verify, recovery and account settings share one card; the intro video panel is kept.
- Platform: sidebar with a sliding marker and the user block (desktop), scrolling tab row (mobile), compact page titles,
  one "next step" card on the participant dashboard, readiness on one line; in live mode the dashboard shows the
  published programme instead of the sample schedule and no merch mock-up. Organizer, judge and crew screens take the
  new primitives (`Panel`, `StatusTag`, `Tabs`, `Table`, `Metric`, `Stepper`) without behaviour changes.
- Motion: see `MOTION_SYSTEM.md` → Platform redesign (assembly, convergence, continuity).
- Behaviour changes worth knowing: the public menu button is hidden on desktop; after a demo application is sent the
  page scrolls to the top; a script-focused container (`tabindex="-1"`) no longer shows a focus ring.
- Checks (local, synthetic fixtures only): `npm run typecheck` ✓, `npm run lint` ✓ (0 problems), `npm run build:all` ✓.
  Playwright full suite on the final build: **96 passed, 1 skipped, 1 failed** — the failure was
  `live.spec.ts › motion + navigation` on live-1440 reporting one 404 resource in the console. It did not reproduce:
  the same test passed alone and in five later runs of the api + live-1440 projects. The console listener now records
  the URL, so the next occurrence names the resource. Treat it as an open intermittent issue, not as fixed.
  Tests changed: desktop no longer opens the menu (asserts the button is hidden), the projects heading is «Төслүүд»,
  the QR decode test centres the code before the screenshot.
- Visual QA: `node scripts/qa-redesign.mjs <liveUrl> <widths> <tag>` captures every public, account and role screen and
  reports overflow and console errors. Run at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920: five overflows were
  found and fixed (apply stepper at 768/1024, account at 320, stage at 320/375); 1440 and 390 were re-captured clean
  afterwards, the other widths were **not** re-run after those fixes. Captures are in `qa/screens/redesign/` (ignored).
- Not verified: real phones, Safari, Firefox; Lighthouse; the hosted preview (nothing was pushed or deployed in this
  session); real email or Supabase paths (untouched). The presentation (demo) build keeps its older long-form home
  and track/schedule layouts inside the new shell; only its shared pieces were restyled.
- Next action: owner reviews the branch; on approval push `ui/clean-hackathon-platform-20261201` for a Vercel preview.
  Do not merge to `main` before the preview is approved.

### Follow-up, same day (second pass)
- Close review of judge, crew and control-center screens: check-in table no longer clips its action column, choice
  tiles use body-size text, alert boxes lost their heavy frames, the dashboard announcements panel has an empty state.
  Certificate and guardian pages are centred with one line of guidance; the public footer sits at the bottom of the
  window on short pages.
- Checks on the final build: typecheck ✓, lint ✓, `npm run build:all` ✓, Playwright full suite **97 passed, 1 skipped,
  0 failed**. The intermittent 404 from the first pass did not appear in this run or in five targeted runs; its cause
  is still unknown.
- Width sweep re-run after the fixes at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px over 38 screens
  (`qa/screens/redesign/sweep2`): one overflow left (account at 320 px, the two-step heading), fixed and re-checked
  with `scripts/qa-overflow.mjs`. No console errors.
