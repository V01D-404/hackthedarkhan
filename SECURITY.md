# Security notes

Status: engineered and tested as described below. **Not** independently audited, and **not** a statement of legal
compliance — Mongolian personal-data, child-protection and consent requirements must be reviewed by a qualified
person before real registration opens. The in-app consent texts are marked DRAFT for that reason.

## Hosted protections added in the workshop update

Account creation and event enrollment default to closed. Hosted access to admin, organizer, crew and judge privileges requires a verified email, a database role and membership in the server-only `HTD_STAFF_EMAILS` allowlist. The outbox route is disabled in hosted mode. Evidence uses a private Supabase bucket, and hosted mode requires real PostgreSQL and an HTTPS origin. See [HANDOFF.md](HANDOFF.md) for verified and pending checks.

## What is implemented

| Area | Mechanism | Where |
|---|---|---|
| Passwords | scrypt (Node `crypto`, N=2¹⁵, r=8, p=1, random 16-byte salt), ≥10 characters, timing-safe compare | `server/auth/password.ts` |
| Sessions | 32 random bytes in an HTTP-only, SameSite=Lax cookie (Secure when `APP_URL` is https); only the SHA-256 hash is stored; server-side expiry; revoked on password reset/change | `server/auth/session.ts` |
| Authorization | every write goes through `dispatch()`: role check from the database → Zod validation → handler. No role, user id or judge id is ever taken from the client | `server/actions.ts` |
| Read scoping (IDOR) | the read model is built per caller; out-of-scope rows are never serialised; ids of hidden people are never accepted for invites | `server/view.ts` |
| CSRF | SameSite=Lax cookies + Origin / `Sec-Fetch-Site` check on every non-GET + JSON-only bodies | `server/http.ts` |
| Injection | all SQL through Drizzle parameter binding (no string-built queries with user input) | `server/**` |
| Rate limiting | PostgreSQL-backed fixed windows on register, login (per IP and per email), verify, forgot, reset, uploads, actions | `server/rate-limit.ts` |
| Account lockout | 8 failed sign-ins → 15-minute lock | `server/accounts.ts` |
| Enumeration | sign-up and forgot-password answer identically for known and unknown emails; sign-in errors are generic | `server/accounts.ts` |
| Tokens | email-verify and reset tokens are random, hashed at rest, expiring, single use | `server/accounts.ts` |
| Uploads | type decided by magic bytes (PNG/JPG/WEBP/PDF only), size limit, max files, random storage key outside the web root, served as attachment with `nosniff`, never executed; 404 for anyone outside the team / assigned judges / organizers | `server/uploads.ts` |
| Races | row locks + unique/partial-unique indexes + atomic UPDATEs (team cap, duplicate check-in, capacity, stock) | `server/actions.ts`, schema |
| Tickets | random 12-character codes (≈60 bits), no personal data in the QR | `newTicketToken()` |
| Headers | CSP (same-origin, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, COOP | `next.config.ts` |
| Errors | typed errors → bilingual message; unexpected errors → generic 500, details only in the server log (no stack, no SQL) | `server/http.ts` |
| Audit | append-only `audit_logs` for reviews, role changes, lifecycle, unlocks, publication, check-ins | `server/audit.ts` |
| Environment | validated with Zod at first use; secrets only in server code; `.env*` git-ignored | `server/env.ts` |
| Launch control | lifecycle gate (default INTERNAL_TESTING); registration cannot open over fixtures | `actions.setLifecycle` |
| Minors | coarse age band only; guardian name/contact visible to organizers only; minors are discoverable only inside their own age band and only if they opted in; enrollment requires verification of applicable guardian consent | `actions`, `view` |

## Verified by automated tests (`tests/api`, `tests/live`)

Anonymous access, security headers, cross-origin POST refusal, gated sign-up, single-use verification, validation,
duplicate applications, capacity under review, nine role-escalation attempts, organizer-vs-admin limits, read-model
privacy (bands, tickets, scores, no emails), concurrent invites for one seat, invitation IDOR, concurrent duplicate
check-ins, server-side deadline, judge assignment/maxima/lock/unlock/recusal, publication privacy, upload type and
access rules, password reset revoking sessions, lockout, lifecycle transitions and the fixture guard.

## Known gaps (do before real registration)

- No multi-factor authentication for organizers/administrators.
- CSP still allows inline scripts/styles (Next.js hydration + the boot script); move to nonces.
- Uploads are not malware-scanned; storage is local disk (use private object storage in production).
- No automated backups configured here — see `DEPLOYMENT.md`.
- Rate limiting trusts `X-Forwarded-For`; deploy behind a proxy that sets it.
- No account deletion / data export self-service yet (administrators can remove accounts in the database).
- Guardian consent is recorded and verified manually by an organizer; there is no guardian-facing flow.
- Dependency and penetration review have not been performed.
