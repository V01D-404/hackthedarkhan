# Architecture

HACK THE DARKHAN is one Next.js 16 (App Router, React 19, TypeScript strict) codebase with **two build targets**:

| Target | Command | What it is |
|---|---|---|
| **live** (default) | `npm run build` → `.next` | Full stack: PostgreSQL, accounts, server-side authorization, real event workflows |
| **demo** | `npm run build:demo` → `.next-demo`, `npm run build:static` → `out/` | Frontend-only presentation with fictional data in the browser (no server, works offline) |

The switch is `NEXT_PUBLIC_APP_MODE` (set by `next.config.ts`; `LIVE` in `src/lib/app-mode.ts`). Files named
`*.live.ts(x)` — every API route and the account pages — only exist in the live build (`pageExtensions`).
Live mode **never** falls back to fictional data: if the server is unreachable the UI says so.

## Layers

```
Browser (React client components)
  └─ src/lib/demo/store.tsx      one store, two drivers
        demo driver: pure transitions on browser state (localStorage)
        live driver: GET /api/state  →  role-scoped read model
                     POST /api/actions { type, payload }  →  authoritative state back
  └─ src/lib/demo/actions.ts     named actions: A.inviteBuilder(id) = { type, payload, local }

Route handlers (src/app/api/**/route.live.ts) — thin: session → rate limit → dispatch → JSON
  /api/state          read model for the caller (anonymous = public data only)
  /api/actions        every state-changing event operation
  /api/auth/[op]      register | login | logout | verify | resend | forgot | reset | profile | password
  /api/uploads[/id]   private evidence files
  /api/admin/outbox   queued email (administrators)
  /api/health         liveness + database

Server (src/server/**, never imported by client code except `import type`)
  env.ts          Zod-validated environment
  db/schema.ts    Drizzle schema (27 tables)      db/client.ts   PostgreSQL or embedded PGlite
  auth/*          scrypt passwords, hashed session tokens, role checks
  accounts.ts     account lifecycle               actions.ts     action registry (roles + Zod + transaction)
  view.ts         role-scoped read model          uploads.ts     private file storage
  rate-limit.ts   DB-backed fixed windows         audit.ts       append-only audit log
  email.ts        outbox + optional provider      seed.ts        admin bootstrap + fictional fixtures
```

## Why one read model and one action endpoint

The frontend demo already rendered every screen from one typed state object and changed it through named
transitions. The backend keeps that contract: `buildView(user)` returns the same shape, built from PostgreSQL and
filtered by role, and each transition became a server action with the same name. The existing UI therefore works
unchanged on real data, and there is exactly one place (`src/server/actions.ts`) where authorization and validation
for writes live, and one place (`src/server/view.ts`) that decides what a user may read.

## Request flow for a write

1. `handle()` checks the request origin (CSRF defence in depth) and converts errors to safe JSON.
2. `requireUser()` loads the session from the HTTP-only cookie and the user's roles **from the database**.
3. Per-user rate limit.
4. `dispatch()` — role check for the action → Zod validation of the payload → handler inside **one transaction**
   (row locks where races matter) → audit entry.
5. The response carries the fresh role-scoped state, so the UI never shows a guess.

## Database

PostgreSQL through Drizzle ORM. In production set `DATABASE_URL`. Without it (local development, tests) the same
schema and SQL migrations run on **PGlite**, an embedded PostgreSQL engine, persisted to `.data/pglite` — real
Postgres semantics (constraints, partial unique indexes, `SELECT … FOR UPDATE`) with nothing to install.
See `DATABASE_SCHEMA.md`.

## Event lifecycle (launch control)

`event_settings.lifecycle`: `CONCEPT → INTERNAL_TESTING → REGISTRATION_OPEN ⇄ REGISTRATION_CLOSED → EVENT_LIVE →
EVENT_COMPLETED`. Default **INTERNAL_TESTING**. Only administrators change it, only along valid edges, and
`REGISTRATION_OPEN` is refused while fictional fixture accounts exist. The lifecycle gates the **hackathon application**
(open in `INTERNAL_TESTING` and `REGISTRATION_OPEN`), not account creation.

## Accounts and sign-in

Creating an account is open to everyone and needs no access code and no organizer approval: name, email, password →
a branded verification email → the link activates the account, starts a session and lands on the dashboard
(`/demo`). Unverified accounts cannot sign in. Resend has a 60-second per-address cooldown; expired, used and
invalid links are told apart. Google Sign-In (`src/server/auth/google.ts`, OAuth code flow with PKCE, state and
nonce) is offered when `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set. Mail goes out through SMTP or Resend
(`src/server/email.ts`, templates in `src/server/email-templates.ts`); without a provider nothing is delivered and
the screens say so. Applying to the hackathon stays a separate, organizer-reviewed workflow.

## Frontend

- `src/app/(public)` editorial site, `src/app/(platform)` role workspaces, shared providers in `src/app/layout.tsx`.
- Bilingual (MN/EN): `src/lib/i18n` — every string via `t()`; server messages are `{ mn, en }`.
- Motion: `src/app/motion.css` + `src/components/motion/reveal.tsx` (see `MOTION_SYSTEM.md`).

## Tests

`npm test` (Playwright, local Edge): unit (pure logic) · api (backend integration on in-memory Postgres) ·
live-1440 / live-390 (browser journeys on the real backend + motion) · desktop-1440 / mobile-390 (demo journeys).
