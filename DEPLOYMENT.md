# Deployment and operations

Nothing has been deployed. Public registration stays closed until an administrator moves the event lifecycle to
`REGISTRATION_OPEN` — do that only after written approval, a confirmed venue/date, and a legal review of consent
and data handling.

## Local development (Windows PowerShell)

```powershell
npm ci
```

```powershell
npm run dev
```

No database install is needed: an embedded PostgreSQL (PGlite) is created in `.data/pglite` and migrated on start.
`.env.local` (git-ignored) holds local values — administrator login, the internal sign-up code and the password of
the fictional test accounts (`builder-k@fixtures.htd.test`, `organizer@…`, `crew@…`, `judge-01@…`, …).
To start from an empty database, stop the server and delete `.data/`.

Presentation mode (no backend, fictional data in the browser):

```powershell
npm run build:demo
```

```powershell
npm run start:demo
```

Offline static copy: `npm run build:static` then `npm run serve:static`.

## Production checklist

1. **PostgreSQL 15+** (managed service recommended). Create a database and a least-privilege role that owns only it.
2. Environment (see `.env.example`): `DATABASE_URL`, `APP_URL` (https), `ADMIN_EMAIL`, `ADMIN_PASSWORD`
   (first start only — remove afterwards), `RESEND_API_KEY` + `EMAIL_FROM` (or another provider wired into
   `src/server/email.ts`), `UPLOAD_DIR` on a persistent private volume. Do **not** set `SEED_FIXTURES`,
   `FIXTURE_PASSWORD` or `RATE_LIMIT_SCALE`.
3. `npm ci` → `npm run build` → `npm run db:migrate` → `npm run db:admin` → `npm start` (Node ≥ 20.9) behind a
   TLS-terminating reverse proxy that sets `X-Forwarded-For` and `X-Forwarded-Host`.
4. Sign in as the administrator, change the password, grant organizer/crew/judge roles, set capacity, merch stock
   and the submission deadline.
5. Configure email delivery (`SMTP_*` or `RESEND_API_KEY`, plus `EMAIL_FROM`) — sign-up cannot be completed
   without it — and, optionally, Google Sign-In (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, redirect URI
   `<APP_URL>/api/auth/google-callback`). Account creation is open to anyone who can reach the site; use the
   lifecycle (`CONCEPT` closes applications) to control when hackathon applications are accepted.
6. Before opening: remove fixtures if any, confirm email delivery, backups and the legal review, then
   `REGISTRATION_OPEN`.

Hosting notes: any Node host with a persistent disk or object storage works. Serverless platforms need a pooled
Postgres connection and object storage for uploads (local disk is not persistent there). Vercel Hobby is for
non-commercial use — check the plan before using it for a sponsored event.

## Backup and recovery

- **Database:** enable the provider's point-in-time recovery, plus a nightly logical dump
  (`pg_dump --format=custom`) kept for 30 days in a second location. Test a restore before the event.
- **Uploads:** back up `UPLOAD_DIR` (or enable versioning on the bucket) on the same schedule.
- **Event day:** take a manual dump before doors open and after judging closes. Export the participant list
  (organizer → CSV) on paper/USB as an offline fallback for check-in.
- **Recovery:** restore the dump into a fresh database, point `DATABASE_URL` at it, run `npm run db:migrate`,
  restart. Sessions survive (they live in the database). The audit log is part of the dump.
- **Rollback:** migrations are forward-only SQL; deploy a new migration to undo a change and keep the previous
  build artefact to redeploy quickly.

## Monitoring

`GET /api/health` (200/503) for uptime checks. Server logs contain request path + error message only (no bodies,
no personal data). The organizer dashboard's activity log is the operational audit trail.
