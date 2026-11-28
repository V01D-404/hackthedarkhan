# Design rationale

**Direction:** contemporary editorial technology festival (public site) + disciplined event operations UI
(platform). Warm, crafted, industrial, optimistic, reliable — built from the supplied HTD assets, not a SaaS
template. References (erxes, Hacktoberfest, Space Apps) informed *lessons* only: modular ops IA, editorial
storytelling + merch culture, an understandable participant journey. No layouts, assets or copy were taken.

## Brand system

- **Mark + mascot**: supplied rasters only (`public/brand`), rendered at their source aspect ratio, never
  recoloured, rotated, stretched or redrawn. The mark is always on cream/paper/charcoal (never on orange, where
  it would vanish). The mascot is a supporting illustration inside the hero “poster” and on the ticket sticker
  concept — present, but not a giant decoration.
- **Poster logic**: the hero is composed like the supplied poster series — a paper poster with a hard charcoal
  offset shadow, cobalt registration crosshair and “=” glyph, mono coordinates (49.48°N 105.97°E). These are the
  industrial/print cues; paper grain is a 180px SVG noise at very low opacity.
- **Type**: Fira Sans Extra Condensed 600–900 (bundled via `@fontsource`, Cyrillic + Cyrillic-ext so Ө/Ү render in
  the display face) for headlines and the live-text wordmark; Inter Variable for body; JetBrains Mono for
  eyebrows, tokens, timestamps (the “operations” voice). No remote fonts or CDNs.
  Desktop hero 160px, section titles 56px, body 16–18px; mobile hero ~74px, titles 36px.
- **Colour** (all CSS variables in `globals.css @theme`): cream canvas ≈70%, charcoal/orange ≈20%, cobalt ≈10%.
  Contrast was computed, not guessed: charcoal on orange 4.7:1 (so primary buttons use **charcoal text on orange**,
  echoing the poster), white on orange 3.8:1 is never used for small text, `orange-ink #B3300C` (5.0:1 on cream)
  is used for small orange text, cobalt on cream 6.9:1, muted `#665C50` on cream 5.4:1.
- **Radii** 2–12px, 1px tactile lines, almost no shadow. No gradients (except a scrim behind image captions),
  no glassmorphism, no glow, no emoji clouds.

## Gestalt principles → implemented components

| Principle | Where (file) | Why it helps |
|---|---|---|
| **Proximity** | `/apply` step 1 (`features/apply/apply-flow.tsx`): identity choices (name label, age band, affiliation) are one step; skills and track/team are separate steps. Each `Fieldset` keeps legend → hint → options → error 4–12px apart, while fieldsets are 32px apart. Public sections use 64–96px between sections, 16–24px within. | The eye groups what belongs together; errors sit directly under the field they describe. |
| **Similarity** | One button tier system (`globals.css .btn-*`): orange = the single primary action, charcoal = strong secondary, cobalt = wayfinding/ops navigation, outline/ghost = tertiary, red outline = destructive. One `StatusTag` shape (mono caps, dot) for every state; one `TrackTag` swatch per track everywhere (Digital = charcoal, Engineering = cobalt, Open = orange) — same in tracks page, gallery, judge queue, organizer bars. | Same look ⇒ same meaning across 15 screens; orange is never reused for a status chip, so “primary action” and “state” never get confused. |
| **Figure–ground** | Check-in result (`features/checkin/checkin-desk.tsx`) is the loudest element: 2px border, green/amber/red fill. Organizer opens with “DEMO бүртгэл 26” on paper next to “Бодит бүртгэл 0” on charcoal. Platform pages = cream ground, paper panels; the DEMO strip is a charcoal band. | Presenter and audience immediately see the outcome of an action and the honest status of the project. |
| **Common region** | `Panel` component; QR ticket as a badge with a perforated divider (`features/ticket/ticket-card.tsx`); team roster with 4 visible seats; the judge’s evidence panel vs the **dashed blue** AI-simulation region vs the rubric panel; approval gates in one charcoal block. Plain text is not boxed. | Boundaries say “this is one unit”: e.g. the AI simulation is visibly *outside* the scoring region, reinforcing that it adds 0 points. |
| **Continuity** | Builder journey rail (`components/public/sections.tsx JourneyRail`) — horizontal on desktop, vertical on mobile, same numbered nodes; `Stepper` in `/apply` (vertical left rail on desktop, horizontal on mobile); the tour bar’s 1–7 rail; the `/demo` step list with a line that turns charcoal as steps complete. | The eye follows one line from discover → apply → team → check-in → submit → judge → organizer. |
| **Prägnanz** | Each screen has one dominant orange action: hero “Demo үзэх”, apply “Үргэлжлүүлэх/Илгээх”, check-in “Check-in шалгах”, judge “Оноо түгжих”. Secondary actions are outline/ghost. | Low cognitive load during a 5-minute live demo; nothing competes with the next step. |
| **Connectedness** | Same Builder A, same token, same team name everywhere: roster chips on `/builder` = `/builder/team`; the ticket’s “Check-in” chip changes when crew scans it; a submission instantly appears in two judges’ queues with “Энэ сешн” tag, in the gallery and in organizer counts. All numbers come from `lib/demo/selectors.ts`. | Shows the one-source-of-truth operating model the institution needs to trust. |
| **Closure** | `/builder` readiness checklist (5 steps, progress bar), `/demo` completion marks, empty roster seats drawn as dashed “Сул суудал” slots, stepper ✓ marks, “3/4 суудал” counters. | Partial progress makes the whole journey legible without explaining everything on one screen. |
| **Symmetry & order** | 12-column grid, 1280px public / 1440px platform max width; editorial asymmetry only in heroes (7/5 split) and section headings (7/5 split title/lede); data screens use calm 3/5/4 or 8/4 columns. | Scanning stays easy on dense screens; asymmetry is reserved for storytelling. |
| **Common fate (subtle)** | `anim-rise` (220ms) on newly added roster members, toasts, gallery cards and check-in results; progress bars animate width 200ms. `prefers-reduced-motion` disables all animation. | Related updates move together; nothing depends on motion to be understood. |

## Language switch (MN / EN)

One segmented **MN | EN** control (`components/ui/lang-switch.tsx`) in the same place on every page — the right end of the
dark status strip — plus a large version in the mobile menu and footer (Similarity + Proximity). It is a real toggle group
(`aria-pressed`, `lang` on each button, labelled “Хэл сонгох / Choose language”) and updates `<html lang>` so screen readers
switch pronunciation. The display face already covers Latin and Cyrillic, so both languages keep the same typographic rhythm;
English headlines were written to similar lengths so the poster layout does not reflow badly.

## Information architecture

- Public nav: Тухай · Чиглэлүүд · Хуваарь · Төслүүд · FAQ + “Төслийн санал” (ghost) + “Demo үзэх” (primary).
  The platform routes are **not** in the public nav; they live behind `/demo` and the footer.
- Platform: sticky DEMO strip + header with breadcrumb (“Event OS › role”), a role `<select>` (explicitly “not
  authentication”), desktop side nav grouped by role, mobile tabs for the current role’s pages (never hidden).
- Guided tour: deep links through the 7 scenario steps; the step indicator follows the current URL.

## Accessibility decisions

Semantic landmarks and one `h1` per page, skip link, visible 3px cobalt focus ring (orange on dark), labelled
inputs/fieldsets with `aria-describedby` for hints/errors, error summaries with `role="alert"`, polite/assertive
live regions for feedback, native `<dialog>` for confirmations, native `<details>` accordion, `aria-current`
for nav/steps, tables in their own focusable scroll regions, 44px minimum targets on mobile, `aria-disabled`
controls that remain focusable and explain *why* an action is rejected (team cap, age band).
