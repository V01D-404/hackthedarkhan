# UI architecture & visual specification

## Goal and visual hierarchy
Visitor decides if this is a credible innovation event in 5 seconds. Institutional reviewer sees the concept, then how it operates. The product should read as maker festival first, professional event OS second. Large condensed brand wordmark, orange mark and mascot, cream material surface, expressive but sparse cobalt signage. Use reference assets, not stock generated characters. Keep partner area as text “Хамтын ажиллагаа — хэлэлцэж буй”; no logos.

### Provisional digital tokens (sampled direction, not print standards)
| Token | Value | Usage |
|---|---|---|
| brand-orange | #F04416 | primary buttons, large headings, bands, mark |
| cream | #F3E9D7 | main public canvas |
| paper | #FFF9ED | raised sections / forms |
| charcoal | #171717 | text, black panels |
| cobalt | #0648AE | links, ops tags, secondary action |
| muted | #665C50 | secondary text on cream |
| line | #D3C6B4 | separators |
| success / warning / danger | #166534 / #92400E / #B91C1C | status only |

Verify contrasts using final colors; white-on-orange small text may fail, use charcoal or darker orange where required. Use Inter/Noto Sans or other locally available Cyrillic-complete fonts for body; display a condensed Cyrillic-capable font with fallback. No redistributed font files in this pack. Headline 56–88 desktop / 40–48 mobile; H2 32–48 / 26–32; body 16–18 / 16; small 13–14. Dashboard H1 28–36. 4/8px spacing base, 16/24/32/48/64/96; radius 4–12, tactile 1px lines, minimal shadow. Page max 1280px; 12-column desktop 24px gutters; 6-column tablet, 4 mobile; mobile horizontal pad16; desktop 32–64. Touch targets 44px. Avoid repetitive cards for every paragraph.

## Screen matrix and layout
| Route | Hero/primary action | Content / desktop | Mobile |
|---|---|---|---|
| `/` | mascot + headline / Demo үзэх | top nav, 2-col editorial hero, metrics strip, 3 category columns, journey, merch image, organizing committee, FAQ, plan-status footer | stack mascot and title, scroll sections, sticky or visible demo CTA |
| `/demo` | Start tour / Reset | guided flow + role switcher + demo caveat | compact dropdown role + step links |
| `/apply` | multi-step progress / Continue | left overview 3/12, right form 9/12, preview and validation | single form, fixed progress above, back/continue |
| `/builder` | ticket / View team | side nav, welcome, ticket, schedule, team, project, help | card sections, QR accessible and readable |
| `/builder/team` | Create or Find | recommendation feature with explanation, filtered fictional member grid, team seats; invitations tray | filter drawer, team summary sticky, cards list |
| `/crew/check-in` | scan/manual | ticket input, result, recent log, counters | one-column scan/input + status; large controls |
| `/crew/resources` | checkout/return | equipment stock, condition, loan and meals/merch | list + bottom sheet or dialog |
| `/builder/submit` | draft / Submit | steps for project, evidence, declarations, review | one-column upload mock + validation |
| `/projects` | Explore demos | gallery with category filters and fictional examples | responsive 1-column cards |
| `/judge` | score assigned project | left queue, center evidence, right rubric+comment; human verification, lock | queue list to detail; sticky total and save/lock |
| `/organizer` | event readiness | KPI strip derived from mock state, progress, school/category distribution, readiness gates, participant table, inventory | compact cards, vertical charts, tables scroll within container |

## Components / states
- `BrandMark`, `Mascot`, `Wordmark`, `EventHero`, `SectionHeading`, `DemoBanner`, `StatusTag`, `Metric`, `StepTimeline`, `CategoryTile`, `MerchShowcase`, `RoleSwitcher`, `TicketCard`, `MatchCard`, `TeamRoster`, `FormStepper`, `SkillTag`, `SubmissionCard`, `ScoreRubric`, `EvidencePanel`, `ApprovalChecklist`, `Toast`, `EmptyState`, `ConfirmDialog`, `ResponsiveTable`.
- Every actionable control: default, hover, focus, active, disabled, validation error, meaningful loading only when relevant. Success confirmations localized. Empty team, no results, waitlist and rejected QR. Role switch cannot imply auth. Global demo strip on all views, footer warns no actual registration.
- Use original supplied shirt/tote/cap/badge/stage crops from assets. Mark/mascot transparent derivatives are convenience crops, inspect edge artifacts and source fidelity; use original cream/white version if needed. Production print needs vector/high resolution approved design, test colors, size and textile. Do not create a new mascot.

## UX safeguards
Age-aware fictional matching only with explicit opt-in. No actual signup or private contact. Staff QR must only represent opaque fake identifier; no names in QR. Use one demo store, not fake server requests. All contract and guardian consent UI clearly illustrative, no real signature. Judge scoring only human actions, no extra AI points. No live public results before explicit publish; no personal identity shown in public gallery. Organizers are not prize participants. Under-13 Discord excluded; present participant help/announcements in app, internal Teams separate.

## Quality gates
Brand recognizable instantly; no template-looking purple gradients. Clear headline/action, correct labels, accessible contrast, no overflow, working routes, keyboard interactions, coherent icon sizes, stable imagery, real task completion, low-motion fallback. Reviewer can understand status (proposal vs confirmed) from every relevant section. Use screenshots for design review, compare to brand deck. Keep actual event site disabled until institutional/finance/safety approvals.
