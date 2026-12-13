# HTD V2 — 2026-12-13 release handoff

This is the owner's updated implementation brief for the December 14 institutional demonstration, not permission to collect real registrations. It supersedes stale event assumptions in AGENTS.md, older Drive drafts and tutorials where they conflict. Keep their engineering and security safeguards.

## Event facts and boundaries

- HACK THE DARKHAN 2027, ZEVQORA with the Darkhan-Uul Children's Council (co-organization agreed in principle, not a signed approval).
- Organizer-selected date: 2027-03-13; intended venue: General Education School No. 31, Darkhan-Uul. Written school approval and venue capacity are pending.
- 15 hours, 07:00–22:00 in Asia/Ulaanbaatar; meal, rest, safeguarding and controlled pickup plan must be approved before public registration. Do not replace it with the outdated five-hour draft.
- 150 eligible school students, 20 separate adult mentors, 5 judges, approximately 25 other crew/staff = approximately 200 core people. The staff allocation is arithmetic planning, not a confirmed roster. Expo visitors are additional and subject to venue occupancy limits.
- Participants: under 18, local general education school students, no university students. Up to 8 per school, 1–4 students per team; 150 seats at that school limit need at least 19 schools. Confirm the school list before opening. Suggested team cap 40; validate it with the owner and the actual floor plan. One mentor per two teams, subject to approved staffing.
- Three categories (Digital & AI, Invention & Engineering, Open Innovation); one Grand Prize and one category award each. Prior cash-prize target MNT 2,000,000, not guaranteed funding.
- T-shirts, badges and stickers belong in the plan. Do not remove them or promise they are funded. Food sponsorship is sought. The finance lead owns the actual workbook; its contents could not be read at handoff. Do not invent figures or repeat the old minimal budget.
- Every team gets an Expo booth, with live visitors and assigned judges walking to booths. Finalists present on stage. Five judges; if 40 teams, three independent scores each, 5 min/visit including transition = 120 min per parallel judging schedule (24 assignments per judge), within 150 min Expo with 30 min reserve. Plan conflicts/recusals and adequate coverage; do not guarantee timing if staffing is insufficient.
- User-facing text and tutorials in Mongolian. Founders Nero, Kyle, Chris; Hüslen has returned. Nero is responsible for brand and motion assets. Do not redesign the brand in the release branch.

## P0: Claude Code implementation

Start from the existing `codex/htd-v2-launch-candidate` branch, which contains the integrated `387f665` lineage and `docs/launch-tutorials.mn.md`. Fetch latest remote state and compare main before changing anything. Do not blindly merge old PRs #5 or #6, rewrite history, force-push, reset a database or duplicate an existing workflow.

1. Audit only release blockers. Reconcile current UI, server validation and data model with the facts above. Test rejection of adult builder admission, normalized school quota, 150-seat concurrent admissions, duplicate submissions, waiting list, team cap, maximum four members, mentor cap/workload, three categories and independent Expo/final scoring. Preserve the pre-existing main intake and reconcile legacy requests before any migration/cutover.
2. Complete builder, mentor, organizer, judge, check-in, admin and sponsor role journeys. Use the current UI labels, role permissions, MFA, consent verification, status messages, QR, booth, phase controls and locked scores. Public data and sponsor views must not expose children, private scores, consent records or contact details.
3. Add a real Mongolian help/tutorial page and contextual help linking the existing role flows. Show registration, mentor application, organizer review, QR, judging and Expo. Use synthetic screenshots/data; keep private staff help role scoped. Clearly distinguish request submitted, admitted, waitlisted and registration closed.
4. Implement the HTD MCP plugin MVP below. Treat it as a separate testable deliverable, not a reason to block core registration/demo if external plugin installation is unavailable.
5. Build and run typecheck, lint, live/demo builds, legacy unit/API and V2 PostgreSQL/browser tests serially per existing release guide. Rehearse desktop/mobile, authorization, rejection/edge cases, actual form gates, and offline fallback. Record exact commit and test evidence. Do not claim local checks or deployed workflows passed if not run.
6. Deploy a protected preview to the user's existing hackthedarkhan-v2 project and separate V2 Supabase only with the owner's approved credentials and scope. Verify backups, migration journal, least-privilege runtime, no real participant data, mail in controlled test, health, MFA/SSO and rollback. No raw keys in repository or logs.
7. Open one reviewable PR into main, with checks, diff summary and rollback notes. Merge only after tests pass, conflicts are resolved and the owner approves the exact release/production impact. Do not promote or open registration merely because main was merged. Keep all public enrollment gates closed until written institutional, safety, privacy and funding decisions are recorded.
8. Update HANDOFF.md with actual changes, branch/commit, tests, preview, blockers and next owner action. Never overwrite another agent's current work.

## HTD MCP plugin MVP (proposed implementation scope)

Use official TypeScript MCP SDK and Streamable HTTP `/mcp` (or a separately deployed authorized server if required by the current architecture). Review official current MCP/OpenAI docs before implementation. Expose only constrained read-only tools initially:

- `get_event_info`: approved public facts and registration status; explicit proposed vs confirmed.
- `get_registration_guide`: builder or mentor guide and canonical URL, no participant data.
- `get_schedule`: published schedule only.
- `get_rules`: approved public rules and versions.
- `get_capacity_summary`: public or explicitly authorized aggregate counts; never identities, waitlist names or exact private school roster.
- `get_operations_summary`: authenticated staff only, aggregate tasks/check-in/submission/mentor counts, no personal records.
- `get_team_coverage_summary`: authenticated staff only, aggregate unassigned mentor/team and judging coverage counts.

Validate credentials and role on server per request for protected tools. Use OAuth 2.1 per MCP authorization requirements; do not substitute a global service key or rely on chat instructions for authorization. Return minimal schema-validated results, correct readOnlyHint/openWorldHint/destructiveHint annotations, no SQL execution tool, no arbitrary data access, no mutation tools in MVP. If OAuth is not ready, ship public read-only tools only and keep staff tools disabled. Run MCP Inspector and ChatGPT custom-plugin connection tests (workspace permission dependent); document endpoint and test results, no credentials. No public release of demo/fictional data as real stats.

References: https://developers.openai.com/plugins/build/mcp-server ; https://developers.openai.com/plugins/build/auth ; https://developers.openai.com/api/docs/guides/custom-mcp-server.

## Monday demonstration (December 14)

Show a synthetic participant journey, mentor request, organizer approval/assignment, QR check-in, booth, judge and results, and the MCP tool querying the same safe event data. Show the real state of registration (closed). No real children or email recipients in the demonstration.

The finance and operations leads separately provide their actual source plans. Integrate them into one deck and approved guideline; do not silently change their budget or schedule. Ask Education Department for review, school liaison/distribution, venue coordination and adult safeguarding contact. Ask Children's Council for named staff/shift leads, school outreach, check-in, guest direction and Expo support. Written approval and responsibility owners are meeting outputs.

## Motion handoff

Nero owns visual direction, branding and production of launch visuals. Preserve original 3D hero, assets, typography, and motion primitives. Use the existing brand assets; no generic SaaS redesign. Capture clean synthetic screen recordings at phone/desktop sizes for the motion editor. Suggested four videos: vertical launch teaser, builder tutorial, mentor tutorial, organizer/MCP tutorial. Do not use a registration-open call to action until that state is actually authorized. No unsupported "largest" claim, fabricated sponsor, guaranteed prize, or unlicensed audio.
