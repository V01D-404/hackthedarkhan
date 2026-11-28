# HACK THE DARKHAN 2027 — CLAUDE CODE MASTER PROMPT
## Frontend-first, premium event platform, demo-only, Gestalt-driven

You are acting as a principal product designer, design-systems architect, senior Next.js frontend engineer, and meticulous QA engineer. Your task is to **IMPLEMENT** a visually exceptional, fully navigable, highly polished, frontend-first concept platform for **HACK THE DARKHAN**. You are working inside the user's local project. This is for an institutional/partner pitch and a real 5-minute interactive demonstration, **not** a launched event or production application.

**Do not only write a plan, wireframe, or pitch deck. Build, run, inspect, and refine the working frontend.** Work autonomously through the implementation stages below. Prioritize exceptional visual quality before adding complex functionality. Do not ask questions that the source documents already answer.

## 0 — Inspect the handoff before touching code

The user will place `HACK_THE_DARKHAN_2027_AI_HANDOFF.zip` in the workspace or supply its extracted `HTD_HANDOFF/` directory. First inspect the current repository. If the zip is present but not extracted, extract it safely into a reference folder. Preserve all source assets and existing user code. Read in this order:

1. `HTD_HANDOFF/README.md`
2. `HTD_HANDOFF/01_CONTEXT/MASTER_CONTEXT.md` — canonical facts and constraints
3. `HTD_HANDOFF/03_PLATFORM/UI_SPEC.md`
4. `HTD_HANDOFF/03_PLATFORM/DEMO_SCENARIO.md`
5. `HTD_HANDOFF/03_PLATFORM/demo-config.json` — proposed and fictional values
6. `HTD_HANDOFF/04_BRAND/BRAND_GUIDE.md` and `tokens.css`
7. Inspect brand PNGs visually in `HTD_HANDOFF/04_BRAND/assets/`
8. `HTD_HANDOFF/03_PLATFORM/AGENT_PROMPT.md` for additional detailed functional behavior
9. The `05_DECK/` preview / presentation for the intended art direction.

Source precedence: latest explicit decisions in `MASTER_CONTEXT.md` and original brand images are authoritative; proposed values must stay labeled proposed; pending items stay pending. `06_ARCHIVE/` is superseded history. Do not silently turn old assumptions into facts. Any external UX references are inspiration, NOT authoritative sources for HTD event facts.

## 1 — Product concept and non-negotiable scope

Create **ONE COHESIVE PRODUCT** with two connected experiences:

**A. Public-facing event website** — a world-class, editorial hackathon landing experience that looks like a serious national innovation event. Strong event identity; audience can understand mission, tracks, journey, merch concepts, rules, FAQ and proposal status.

**B. Interactive event-platform demo** — an integrated product UI for applicant/builder, crew, judge and organizer. Every screen should look production-grade, but use **only explicitly fictional, deterministic local mock data**. It should feel like a believable event operating system while revealing that nothing is live.

This is explicitly **FRONTEND-FIRST**. DO NOT build a backend, database, real authentication, email, SMS, cloud storage, API routes, payment system, real registration, real messaging, real AI scoring, third-party analytics, or real integrations. Do not request API keys or service credentials. Do not add Supabase/Firebase/Prisma/Express or server-side infrastructure just to make the demo work. No actual signup or collection of real personal/minor data. Do not publicly deploy, buy services, or push to a remote repo without user approval.

## 2 — Canonical event facts and honest copy

- Brand/event: **HACK THE DARKHAN**, organized by **ZEVQORA**, a student-led technology team, not a verified incorporated company.
- Location: **Darkhan, Mongolia**. Target: **January 2027**, exact date and venue **NOT confirmed**.
- Format: **100% in person**, one day, proposed 12–15 hours; default proposed flow 08:00–20:00. No online competition track.
- National invitation: everyone from Mongolia, all ages and skill levels; age-dependent participation, consent and safety policies are pending and must never be described as approved.
- Teams: up to **4** people; solo status pending final rules.
- Proposed tracks: **Digital & AI**, **Invention & Engineering**, **Open Innovation**. Not a programming-only or hardware-only contest. Include real-world inventions, safe physical prototypes, startups, and creative solutions.
- Planning target: **50–80** builders, stretch **120** only if resources permit. **80** is an illustrative planning number, NOT registered attendance. Never say 'Mongolia's largest' as a fact.
- Free participation is a **goal conditional on funding**. Event awards, sponsor support, venue, equipment and merch manufacturing remain conditional.
- No sponsors or official institutional endorsement are confirmed. No actual sponsor/government logos, invented testimonials, fake past attendees or fabricated achievements.
- Project stage is **pre-approval**. Use a persistent but tasteful `DEMO / ТӨСЛИЙН КОНЦЕПЦ` indicator on simulated screens. Public copy clearly states `2027 оны 1-р сар · Огноо, байршил баталгаажаагүй` where relevant.
- Language: **Mongolian-first**, correct Cyrillic spelling, English for some technology terms and the official brand name.
- Brand voice: ambitious, accessible, direct, maker-led, inclusive, confident but never misleading. Headline direction: **“БОДИТ САНАА. БОДИТ БҮТЭЭЛ.”** and “Build. Invent. Make it real.”

## 3 — Visual ambition and references

Reference the PRODUCT DESIGN LESSONS of:
- **erxes.io**: cohesive modular interfaces, clear information architecture, high-trust product UI, dense-but-readable operational dashboards.
- **hacktoberfest.com**: powerful brand storytelling, editorial typography, memorable community visual identity, participant steps and merchandise culture.
- **spaceappschallenge.org**: understandable participant journey, challenge/track browsing, team formation, project submissions and event lifecycle.

**Do not copy** their logos, layouts, source, illustrations, visual assets, or wording. Hacktoberfest's online modes do NOT apply to this entirely onsite event. NASA's team size and timeline do NOT apply. Our own brand and handoff are the source of truth.

Art direction: **contemporary editorial technology festival + disciplined event operations UI**. Visual personality is warm, crafted, industrial, optimistic and reliable. Avoid looking like a gaming website or a generic SaaS template.

Use the real supplied HTD assets. Main visual identity: original **orange three-ray mark** prominently; supplied marmot mascot is an **optional restrained supporting illustration**, not a giant childish decoration. Never invent/redraw another mascot, stretch the mark or alter originals. Showcase real supplied merch/stage concept photographs with visible 'concept/mockup' labels. These are references, NOT manufactured products or photos from a past event.

Digital tokens (provisional):
- Orange `#F04416` for primary brand energy and large visual accents.
- Cream `#F3E9D7` main public canvas; paper `#FFF9ED` form/panel surface.
- Charcoal `#171717` typography, strong sections and operations surfaces.
- Cobalt `#0648AE` navigation, secondary wayfinding and purposeful interactive elements.
- Secondary text `#665C50`, separators `#D3C6B4`, status semantic colors from `tokens.css`.

Use CSS variables rather than scattered color strings. Approx. 70% cream/neutral, 20% dark/orange, 10% cobalt. Never rely on tiny white text on orange without verifying contrast. No purple gradients, excessive glow, glassmorphism, giant rounded pills, random emoji/icon clouds, generic AI hero art, or motion-heavy backgrounds. Use subtle print/paper/industrial cues without texture harming legibility.

Typography: large bold/condensed **Cyrillic-capable** display styling, accessible body text with system/local fallbacks. No dependency on remote Google Fonts/CDNs. Headline desktop approx. 64–96px where composition allows, mobile 40–48px; legible 16–18px body. Purposeful type scale, tight heading rhythm. Distinct editorial public-facing pages and more compact, consistent work-oriented role dashboards.

Layouts: max width ~1280px, 12-column desktop grid, clean tablet and mobile stacking, 4/8px spacing system, predictable components and restrained radii (4–12px). Use generous asymmetrical hero whitespace, controlled large orange/charcoal panels, lines and numbered editorial sections. Landing may be dynamic and asymmetrical; data-heavy screens should be calm and disciplined.

## 4 — REQUIRED Gestalt design system (not just terminology)

Apply Gestalt principles **explicitly in implementation** and explain decisions in `DESIGN_RATIONALE.md`:

1. **Proximity:** Group title, explanatory copy, metadata, actions and errors by meaningful spatial intervals. Stronger space BETWEEN unrelated sections than WITHIN a section. Example: applicant's identity fields grouped separately from skill/category choices.
2. **Similarity:** Identical UI patterns mean identical functions. Role controls, track tags, progress markers, button tiers and status chips must use consistent shape, type, color, hover/focus/disabled behavior. Never use the same orange treatment for unrelated semantic states.
3. **Figure–Ground:** Use precise contrast/section layering so users immediately distinguish primary CTA, background, current step and active dashboard context. Cream public surfaces, selective charcoal containers, paper forms; readable overlay treatment only if needed.
4. **Common Region:** Enclose meaningful units (team roster, QR ticket, project evidence, scoring form, organizer readiness gates) in common panels with clear boundaries. Avoid meaningless card grids for every text block.
5. **Continuity / Good Continuation:** Show a coherent left-to-right or vertical progression: discover → sample application → team → ticket/check-in → project → judging → operations. A progress stepper should visually lead the eye, including mobile.
6. **Prägnanz / Good Form:** Simplify each screen around one main decision and a clear hierarchy, one dominant CTA per section, low cognitive load, no decorative clutter or ten equal-weight buttons.
7. **Connectedness:** Connected elements must visibly reflect relationship, e.g. teammate chips linked to their roster, ticket status linked to crew check-in, submission linked to judge evidence and dashboard metrics. Use consistent labels and data across screens.
8. **Closure:** Partial progress patterns and step states should make the full journey legible without explaining everything on one screen. Clear completion/confirmation states.
9. **Symmetry and Order:** Harmonize columns and alignment; use selective editorial asymmetry only when it improves hierarchy rather than sabotaging scanning.
10. **Common Fate (subtle):** Related state updates may animate together with restrained 150–250ms motion, but interactions must still be clear without animation. Respect `prefers-reduced-motion`.

Deliver visual proof: in `DESIGN_RATIONALE.md`, map at least 6 principles to **specific implemented components/sections** and explain why they improve comprehension. Do NOT merely write a generic Gestalt essay.

## 5 — Information architecture and routes

### Public experience (highest visual priority)
- `/` premium homepage: purposeful nav, bold brand hero, short intro, proposed month/onsite badge, two CTAs (`Demo үзэх`, `Төслийн санал`), 3 track descriptions, 6-step builder journey, proposed day schedule, supplied merch showcase, who may participate, FAQ, honest approval-status/sponsor text, appropriate footer. Use actual mark, thoughtful visual composition, concise Mongolian microcopy.
- `/about` or a high-quality anchor section: mission, why Darkhan, inclusivity, organizers' current pre-approval core, concept status. No invented biographies or patronage.
- `/tracks`: thoughtful 3-category editorial directory, details and examples for non-programmers, proposed capacity clearly labelled.
- `/schedule`: proposed one-day timeline with visible 'subject to confirmation' status, not a confirmed calendar.
- `/projects`: FILTERABLE gallery of **fictional DEMO projects**, public cards without personal information, category filter/empty state; no real winners and no public scores before the fictional publish action.
- `/faq`: meaningful frequently asked questions with honest pending answers and simple interactive accordion.

### Demonstration shell and role-based experiences
- `/demo`: presentation-ready tour hub, persistent DEMO strip, prominent `Start Tour`, role switcher, step progress, `Reset Demo` with confirmation, and clear explanation that the controls are simulated, not authentication.
- `/apply`: polished 3–4-step sample application; preset fictional display names, age bands (Junior/Youth/Open), interests, skills, track, team preference, example consent; review and submit to mock store; show a proper result/ticket, with no real contact data collection.
- `/builder`: demo participant dashboard: QR ticket, readiness checklist, proposed schedule, notices, team, merch and submission quick links.
- `/builder/team`: browse simulated complementary teammates, explain skill fit, filters, opt-in invitation, accept/decline, create/join team, 4-person max and age-band safeguard. No real chat, no auto assignment and no cross-age default recommendations.
- `/builder/submit`: create demo submission (digital OR physical), required problem, solution, evidence description, AI/prior work disclosure; save draft and submit; optional mock link, never actual cloud file upload; simulated deadline lock.
- `/crew/check-in`: actual rendered QR encoding a **fictional opaque token** using a local library; manual entry fallback; simulated successful check-in, duplicate rejection, checkout and merch collection flags. These must update builder and organizer views.
- `/crew/resources`: simulated Arduino/equipment loan and return, limited inventory and condition labels; sample meal/merch fulfillment.
- `/judge`: elegant serious scoring UI: reviewer task queue, fictional project/evidence panel, conflict recusal, 5 human rubric inputs with maximums **30 + 25 + 20 + 15 + 10 = 100**, computed total, note, explicit lock, no silent unlock; 'AI technical analysis' only an explainable labeled DEMO simulation with **zero automatic score contribution**.
- `/organizer`: polished high-information-control dashboard: DEMO applicants/checked-in/teams, category distribution, provisional 80-seat target, equipment/merch/meals, approval gates clearly PENDING, judge progress, simple participant table/filters and empty states. DERIVE visible counts from one coherent mock state, never disconnected hard-coded stats. Distinguish `DEMO бүртгэл` from `Бодит бүртгэл: 0`.

Organize navigation into public site vs role-specific workspaces. Do not dump all routes into a single giant top navigation bar. Every visible CTA must have a meaningful route/action. Navigation should be usable on 390px mobile and a 1440px presentation screen. Use obvious role labels, breadcrumb/section context and accessible focus.

## 6 — Mock product behavior and data integrity

Use one typed, deterministic seed store. The supplied `demo-config.json` is a starting point. Data persists across routes via **localStorage** with versioned schema and safe hydration; corrupted data resets gracefully. All demonstrations happen in ONE browser/device — do not imply real-time synchronization across devices.

Use TypeScript models for demo applicant, team, match, ticket, project, equipment loan, judge score and approval state. Prefer a small React Context/useReducer (or lightweight store if justified) plus pure derived selectors. Display deterministic state transitions and feedback for every interaction. Create useful empty/error/success/disabled states, confirmation dialogs, inline validation and localized feedback.

Seed sample `Builder A` etc, no real student names, no sensitive fields. QR contains only an opaque demo token, never a name, email or identity. Match suggestions require explicit action and compatible age bands. Capacity checks and team max 4 must actually work. Non-software submission must not require a GitHub repo. Award totals/venues/partners must not appear as confirmed. Announcements are local sample notices only. Absolutely no real account, payment, identity or submission promises.

For the 5-minute role demo, provide **one guided tour with deep links** and realistic seeded state transitions:
`Homepage → Application → Team match → QR check-in → Demo project submission → Human judging → Organizer dashboard`.
This should be executable without refreshing or changing browser profiles, and resettable to starting data. Use the `DEMO_SCENARIO.md` for the presenter flow.

## 7 — Engineering guardrails

Stack: **Next.js App Router + React + TypeScript + Tailwind CSS + Lucide**, stable versions compatible with installed Node, lock dependencies. Prefer local assets; do not rely on network for app-critical functionality or fonts. Avoid excessive packages. Choose components and primitives with keyboard accessibility, semantic HTML, proper form labels, ARIA live regions for feedback and visible focus outlines. Support `prefers-reduced-motion`.

Suggested structure (adapt to existing project rather than destructively rewrite):

```
src/app/(public)/...               # marketing/public pages
src/app/(platform)/...             # demo role routes
src/components/brand/              # mark, wordmark, brand imagery
src/components/ui/                 # buttons, dialog, form, status, stepper
src/components/layout/             # public shell, platform shell
src/features/{apply,team,checkin,submit,judge,organizer}/
src/lib/demo/{types,seed,store,selectors,transitions}/
src/styles/                       # centralized tokens
public/brand/                     # copied original/derived approved assets
```

If route groups complicate simple routes, choose a simpler structure; user-facing paths must match. Use client components only where interaction/localStorage requires; avoid server-only features that conflict with static/offline demos. If using `next/image`, verify image sizing/static compatibility. Fonts must support Mongolian Cyrillic. Do not use fake backend calls, setTimeout-based fake servers everywhere or unsafe arbitrary code execution. Keep all logic readable and testable. Document deployment limitations; do NOT deploy automatically.

Responsive quality: 360, 390, 768, 1024, 1440px; mobile tap targets >=44px, no horizontal page scroll, data tables scroll in their own regions, responsive dashboard charts/tables, no hidden essential controls. High contrast, meaningful headings, appropriate alt text, consistent icon style. Fast load, stable images, no hydration warnings.

## 8 — Build order: design quality BEFORE feature sprawl

**STAGE A — Foundation and public UI.** Inspect and document sources; create app scaffold, tokens, local asset pipeline, typography and reusable layout components. Implement a SHOWCASE-QUALITY homepage and at least the public `/tracks`, `/schedule`, `/faq` experience. Then run it locally, inspect screenshots at desktop and mobile. If the design looks like a generic template, improve it **before** advancing. The first viewport must immediately communicate HTD's unique identity.

**STAGE B — Coherent platform shell.** Build `/demo`, platform side/top navigation and impressive empty/seeded `/builder`, `/judge`, `/organizer` views. Aim for realistic information architecture, not meaningless decorative KPI cards. Ensure small-screen usability.

**STAGE C — Interactions.** Connect mock application, team, ticket, check-in, submission, judge rubric and organizer metrics with one persistent store. Work through the actual 5-minute walkthrough. Ensure no dead CTAs.

**STAGE D — Polish and verification.** Add robust errors/empty states, clear DEMO labels, keyboard and motion accessibility, offline-friendly local assets, visual consistency and test/rehearsal notes. Re-run screenshots and fix issues.

Do NOT stop after writing a plan, scaffolding an empty project, or displaying a half-built hero. If context or time is constrained, always prioritize: **finished homepage → cohesive dashboard UI → complete core 5-minute happy path → optional edge cases**, and report precisely what is incomplete. Never claim unimplemented buttons work.

## 9 — Tests and acceptance criteria

Create and verify `npm run dev`, `npm run build`, `npm run typecheck`, and `npm run lint` (or document the actual lint command). Use Playwright if available, otherwise run a thorough reproducible manual flow. Test:

- All internal navigation and clear top-level CTA actions; no missing routes/images or console/hydration errors.
- 390px/mobile and 1440px/projector screenshots, additionally 360 and 768; coherent spacing/no page-level overflow.
- Demo application step validation and back navigation; no real PII collection.
- Team accepts and declines a recommendation; rejects fifth team member and incompatible age-band suggestion.
- QR renders actual opaque token; check-in updates relevant views; duplicate entry rejected; checkout/merch states update organizer.
- Both software and nonsoftware project examples submit correctly; simulated deadline toggle prevents new submissions.
- Judge criteria maxima enforced, total computed, recusal/lock works; simulated AI evidence never affects score.
- Organizer counts derive from store; pending approvals not painted as approved.
- Reset restores same deterministic seed; refresh preserves local demo session, malformed localStorage handled.
- Keyboard tab order, visible focus, readable labels, reduced-motion behavior and meaningful status feedback.
- All essential screens operate while the local app is running without third-party network access.

If a screenshot/browser tool is unavailable, say so explicitly; do not invent screenshots or QA passes.

## 10 — Handoff deliverables

Produce working source code plus:
- `README.md` with Windows-friendly setup, local run steps, route list, demo reset, supported constraints, offline presentation instructions and explicit 'demo-only' limitation.
- `DESIGN_RATIONALE.md`: concise Gestalt-to-component implementation map plus visual hierarchy/branding rationale.
- `DEMO_WALKTHROUGH.md`: the exact 5-minute presentation clicks, with expected UI responses and how to reset.
- `DEMO_LIMITATIONS.md`: what is simulated, what is not implemented, and what would require real secure backend/consent/security work later.
- Desktop/mobile screenshots if tooling allows; no fabricated verification.

**Final completion report**: summarize actually completed routes, interactions, design system, build/test outcomes, local URL/run command and known limitations. Do not substitute a verbal summary for code implementation.

**Start now by inspecting files, then implement.** Do not ask for another approval before creating this local frontend. Preserve provided branding and avoid real-world external side effects.
