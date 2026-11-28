# 5-minute demo walkthrough (presenter script)

Mirrors `_reference/HTD_HANDOFF/03_PLATFORM/DEMO_SCENARIO.md`. All screens are fictional; no real registration.

## Before the meeting

1. On the meeting laptop: `npm run build:static`, then `npm run serve:static` → http://localhost:4173
   (fully offline). Alternative: `npm run build` + `npm start` → http://localhost:3000.
2. Browser zoom 100%, projector 16:9 (designed for 1440×900; also works at 1280).
3. Open `/demo` → **Demo сэргээх** → **Тийм, сэргээх** (fresh seed). Close personal tabs.
   For an English-speaking audience press **EN** in the top strip first (top-right, next to Reset). The choice is remembered;
   button names below are the Mongolian ones — in English they read e.g. *Fill with example*, *Continue*, *Send DEMO application*,
   *Create team*, *Invite*, *Scan QR (simulation)*, *Give merch*, *Example: physical*, *Submit DEMO*, *Lock score*.
4. Share only the demo window.

## The run (one tour, no page refresh needed)

| Time | Click | Expected response | Point to make |
|---|---|---|---|
| 0:00 | `/demo` → **Start Tour** | Home page opens; black tour bar at the bottom shows **1/7** | — |
| 0:00–0:40 | Scroll home: hero → plan strip → tracks → journey → merch | Status strip “ТӨСЛИЙН КОНЦЕПЦ · Огноо, байршил баталгаажаагүй”; merch tiles labelled “Концепц · mockup” | Clear identity, onsite, national, proposed January |
| 0:40 | Tour bar → **Бүртгэлийн загвар** | `/apply`, step 1 of 4 | — |
| 0:45 | **Жишээгээр бөглөх** | Builder A · Youth · Дарханы ЕБС selected; toast confirms | No personal data is asked |
| 0:50 | **Үргэлжлүүлэх** ×3 | Stepper fills (✓ marks); category step shows live seats “n/36 (санал)” | — |
| 1:05 | Tick both example consents → **DEMO өргөдөл илгээх** | Success banner + BUILDER ticket with a real QR (`HTD-DEMO-A7F2`) | QR holds only an opaque token |
| 1:20 | Tour bar → **Баг бүрдүүлэх** → **Баг үүсгэх** | Roster “Шинэ Гэрэл 1/4”; 3 explained suggestions (B, C, D, +5 each) | Transparent rule, not AI |
| 1:30 | **Урих** on B, C, D | Three dashed “Урилга хүлээгдэж буй” seats → 4/4 | — |
| 1:40 | In the list below, **Урих** on Builder F | Red toast: rejected, 4-person limit | Cap includes pending invites |
| 1:45 | Roster: B **Зөвшөөрсөн**, C **Татгалзсан**, D **Зөвшөөрсөн** | Members A, B, D; “Татгалзсан: Builder C”; seat freed | Opt-in by the invitee |
| 1:55 | Filter **Бүх бүлэг** → **Урих** on Builder E (Open) | Red toast: age bands don’t match | Age safeguard |
| 2:00 | Tour bar → **QR check-in** → **QR уншуулах (симуляц)** | Green “Зөвшөөрсөн”, counters +1 | Crew view |
| 2:15 | Click **QR уншуулах (симуляц)** again | Amber “Давхар оролт” | Duplicate blocked |
| 2:25 | **Merch олгох** | Button turns “Merch олгосон ✓”; log updates | One source of truth |
| 2:35 | Tour bar → **Төсөл илгээх**; optionally tick **Хугацаа дууссан** to show the lock, then untick | Locked: red banner, submit disabled | Simulated deadline |
| 2:45 | **Жишээ: биет** → **DEMO илгээх** | Submitted card; “Шүүлтэд холбогдсон: Шүүгч 01, Шүүгч 03” | No GitHub needed for physical builds |
| 3:15 | Tour bar → **Хүний шүүлт** | Your project pre-selected in Шүүгч 01’s queue; evidence + dashed blue “AI техникийн шинжилгээ · Онооны нөлөө 0” | AI never scores |
| 3:30 | Type 26 / 20 / 17 / 12 / 8 (optionally type 35 first to show “0–30” error) | Total **83/100** computed | Maxima enforced |
| 3:45 | Note + tick **Прототипыг биечлэн үзэж шалгасан** → **Оноо түгжих** → **83/100 түгжих** | Inputs disabled, “Түгжсэн HH:MM” | No silent unlock |
| 4:10 | Tour bar → **Зохион байгуулагч** | DEMO бүртгэл 26 vs **Бодит бүртгэл 0**; check-in 15; 6 projects; gates all **PENDING** | Control + honesty |
| 4:40 | Optional: **DEMO үр дүн нийтлэх** → `/projects` | Results card labelled fictional | Publish is explicit |
| 4:50 | Closing ask (Nero) — see DEMO_SCENARIO.md | — | Permission, venue, funding, safeguarding |

Optional extras if asked: conflict recusal (`/judge` → “Цас түрэгч робот загвар” → **Татгалзах (recuse)**),
audited unlock (`/organizer` → unlock icon next to a locked score → reason ≥10 chars), equipment loans (`/crew/resources`).

## Language

MN / EN can be switched at any moment, even mid-tour: all screens, earlier toasts and the activity log re-render in the
chosen language. Reset does not change the language.

## Reset

Any platform page → top strip **Demo сэргээх** → **Тийм, сэргээх**. Returns the identical seed.
Refreshing the page keeps the session.

## If something goes wrong

- Blank/odd state: Reset. If storage was edited by hand, the app restores the seed automatically and says so.
- Tour bar closed by accident: `/demo` → **Аялал үргэлжлүүлэх** (or any “Очих” link).
- No internet: use the static build (`serve:static`); it needs no network.
