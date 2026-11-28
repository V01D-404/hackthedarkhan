# Demo limitations

This is a **pre-approval concept demo** (Gate A in MASTER_CONTEXT §9). It must not be presented as a live
service, open registration or confirmed event.

## Simulated (works in the UI, nothing real happens)

| Area | Simulation | Real system would need |
|---|---|---|
| Roles / “login” | Role switcher = navigation. No identity, no permission checks | Authentication, role-based authorization, staff accounts, session security |
| Application | Preset fictional labels only; example consent checkboxes are not legally binding | Consent/guardian flows approved by responsible adults, legal review, data-protection policy, minimal data collection, retention/deletion |
| Acceptance | Rule: accepted unless 80 seats or a track’s proposed seats are full → waitlist | Human review, fair acceptance/waitlist policy, published age-band rules |
| Team invites | The invitee’s accept/decline is pressed by the presenter (labelled “Симуляц”) | Real notifications, invitee consent, moderation, safeguarding for minors |
| Matching | Deterministic rule (2 × missing skills + 1 same track), same age band, opt-in only | Same transparency; no automated mixing of minors and adults |
| QR ticket | Real QR (local `qrcode` lib) encoding an opaque `HTD-DEMO-XXXX` token; scan is simulated (no camera) | Signed/unguessable tokens, server-side validation, offline crew fallback, device management |
| Check-in / merch / meals / equipment | Local state transitions with a log | Server-side records, audit, concurrency across many crew devices |
| Submissions | Text + example links + file *names*; no upload; links are never opened or executed | Secure storage, malware scanning, size limits, deadline enforced server-side |
| Deadline | Manual toggle | Server time, grace rules |
| Judging | Human rubric (30/25/20/15/10), lock, recusal, audited unlock — all local | Assignment engine, independent reviews, tie-break rules, signed audit trail |
| “AI technical analysis” | Deterministic text checks, labelled DEMO, contributes **0 points** | If ever used: documented model, human verification, no effect on scores |
| Results | Organizer “publish” toggle shows averages of ≥2 locked human scores | Formal results approval, prize/tax handling by responsible adults |
| Announcements | Three static sample notices | Moderated messaging; no Discord for under-13s |
| CSV export | Downloads the synthetic seed table with a “SYNTHETIC” header | Access-controlled exports |

## Not implemented

- Any backend, API route, database, email/SMS, push notifications, payments, analytics or tracking.
- Real camera QR scanning (manual entry and a scan simulation are provided).
- Cross-device / multi-user synchronisation (one browser only; tabs of the same browser stay in sync).
- Real file uploads, real repositories or demo links.
- Automated accessibility audit tooling (axe); manual checks done: labels, focus ring, skip link, landmarks,
  live regions, reduced motion, 44px targets — see QA notes below.

## Languages

Mongolian (default) and English are both complete, including seed data and all feedback messages. Text a presenter types
(e.g. a judge note or unlock reason) is stored as typed and is not translated. Browser tab titles show both languages
(`Тухай / About`) because they are set at build time. English copy was written for this demo and has not been reviewed by a
native-speaking editor.

## Facts deliberately shown as pending

Date and venue, approvals (ZDTG/education/venue), sponsors/partners (none confirmed; no logos), funding and
prize fund, free participation, age-band/guardian rules, solo participation, final capacity (80 is a planning
benchmark; 50 min / 120 stretch), merch production, meals.

## Brand assets

Supplied PNGs are used as-is. The transparent mark/mascot are the handoff’s *derived* raster crops — fine for the
web demo, not print masters. Merch and stage images are concept mockups, labelled on every use.

## Deployment

Not deployed. Vercel Hobby is personal/non-commercial; a partner pitch may count as commercial use — prefer the
offline static build or a properly licensed host. Deploying requires explicit owner approval.

## Phase 2 status (full-stack "live" mode)

Implemented and tested: accounts, email verification, password recovery, sessions, roles, lifecycle gate,
applications with organizer review and capacity, guardian-consent verification, teams with invitations and the
four-person cap, tickets and check-in, merch/meal/equipment records, project submission with server-side deadline and
private uploads, judge assignment/scoring/lock/recusal/audited unlock, results publication, announcements, role
management, audit log, motion system and the redesigned home page and navigation.

Not done yet / known limits of live mode:

- No email provider is configured: verification and reset mails are queued in `email_outbox` (administrators read
  them at `/api/admin/outbox`). The Resend integration exists but has not been exercised with a real key.
- No real PostgreSQL server was available on this machine: everything was tested on the embedded PostgreSQL engine
  (PGlite). `DATABASE_URL` + `npm run db:migrate` are implemented but have not been run against a hosted server.
- No camera QR scanning (manual entry / USB scanner input works); no guardian-facing consent flow; no MFA;
  no self-service account deletion; uploads are not malware-scanned (see `SECURITY.md`).
- Platform screens other than home, navigation and account kept their layout and received motion polish only;
  `/about`, `/tracks`, `/schedule`, `/faq` got page transitions but not a full redesign.
- In live mode some secondary labels inside the platform still use presentation wording.
- Copy for the new screens was not reviewed by an editor. Frame-rate profiling on low-end phones, screen readers,
  Safari and Firefox were not tested.
- Legal review of consent and personal-data handling has not happened.

## QA status (what was actually verified)

- `npm run typecheck`, `npm run lint` (0 problems), `npm run build` (live), `npm run build:demo`,
  `npm run build:static` — pass.
- `npm test` (Playwright on local Edge): 103 passed, 1 skipped by design —
  10 logic tests · 14 backend API integration tests (authorization, role escalation, IDOR, concurrent team invites,
  concurrent duplicate check-ins, deadline, judging, uploads, password reset, lockout, lifecycle) ·
  live browser journeys at 1440 px and 390 px (sign-in gate, role-based access, sign-up → verify → apply →
  organizer accepts → ticket → team, crew check-in, organizer centre, hero/menu/reduced-motion, overflow sweep
  360–1920 px) · the original demo journeys at both widths (15 routes, 5-minute tour, language switch).
- Not verified: see the list above.

## Phase 3 status (public experience)

Done: WebGL three-ray sculpture with opening sequence, six-scene home page, full-screen menu, ray page transition,
static fallbacks. Checks after the change: typecheck, lint (0 problems), `npm run build:all`, `npm test` —
103 passed, 1 skipped by design.

`/about`, `/tracks`, `/schedule` and `/faq` were then redesigned in the same language (see MOTION_SYSTEM.md,
"Inner pages").

Not done / not verified: `/projects` and the account pages keep their previous layout (they get the new menu and
transition only). Real phones, low-end GPUs, Safari and Firefox were not tested. The
"gathering" scene uses the supplied concept visuals because no event photography exists. three.js adds a lazy
chunk that loads only on the home page and the four redesigned pages.
