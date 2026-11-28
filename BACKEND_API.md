# Backend API

All endpoints are same-origin JSON, exist only in the live build, and answer errors as
`{ ok: false, code, message: { mn, en } }`. Sessions use the HTTP-only cookie `htd_session`.
State-changing requests must come from the site's own origin.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | none | `{ ok, db }` |
| GET | `/api/state` | optional | `{ user, state, extra }` — role-scoped read model; anonymous callers get public data only |
| POST | `/api/actions` | required | `{ type, payload }` → `{ ok, code?, message, meta?, state, extra }` |
| POST | `/api/auth/register` | none | `{ email, password (≥10), displayName, locale? }` — open; sends the verification email; replies `{ delivery: "email" \| "none", cooldown }` |
| POST | `/api/auth/login` | none | `{ email, password }` — lockout after 8 failures (15 min); `403 unverified` until the email is confirmed |
| POST | `/api/auth/logout` | session | ends the session |
| POST | `/api/auth/verify` | none | `{ token }` single-use; activates the account, starts a session, replies `{ redirect }`. Errors: `400 bad_token`, `410 expired_token`, `409 used_token` |
| POST | `/api/auth/resend` | none / session | `{ email? , token? }` new verification mail; 60 s cooldown per address (`429 cooldown`); same answer whether or not the account exists |
| GET | `/api/auth/google` | none | starts Google Sign-In (`?next=/path`); redirects to Google |
| GET | `/api/auth/google-callback` | none | finishes Google Sign-In; creates or links the account, starts a session; failures return to `/login?error=google_*` |
| POST | `/api/auth/forgot` | none | `{ email }` — same answer whether or not the account exists |
| POST | `/api/auth/reset` | none | `{ token, password }` — signs out every session |
| POST | `/api/auth/profile` | session | `{ displayName, locale? }` |
| POST | `/api/auth/password` | session | `{ current, next }` |
| GET/POST | `/api/uploads` | builder with a team | list / upload one evidence file (multipart `file`) |
| GET | `/api/uploads/{id}` | team member, assigned judge, organizer | download (attachment, `nosniff`); others get 404 |
| GET | `/api/admin/outbox` | admin | queued email while no provider is configured |

## Actions (`POST /api/actions`)

Roles are checked on the server from the database; `admin` passes every role check. The judge id, applicant id and
team of the caller always come from the session, never from the payload.

| type | Who | Payload | Notes |
|---|---|---|---|
| `submitApplication` | signed-in, verified email | `{ input }` | lifecycle INTERNAL_TESTING or REGISTRATION_OPEN; one per user; minors need guardian name + contact |
| `reviewApplication` | organizer | `{ applicantId, decision, note? }` | capacity checked in-transaction; minors need verified guardian consent; issues/revokes ticket + builder role |
| `verifyGuardian` | organizer | `{ applicantId }` | marks guardian consent as checked |
| `createTeam` | accepted participant | `{ name }` | unique name, one active team |
| `inviteBuilder` | team member | `{ applicantId }` | same age band, opted in, cap 4 incl. pending (row lock) |
| `respondInvite` | **the invitee only** | `{ inviteId, accept }` | |
| `withdrawInvite` | member of the inviting team | `{ inviteId }` | |
| `leaveTeam` | team member | `{}` | blocked after submission unless the event allows it |
| `dismissSuggestion` / `restoreSuggestions` | signed-in | `{ applicantId }` / `{}` | |
| `checkIn` | crew, organizer | `{ token }` | atomic; returns `meta.kind` = `ok` / `duplicate` / `invalid`; every attempt is recorded |
| `checkOut` | crew, organizer | `{ applicantId }` | |
| `setFulfillment` | crew, organizer | `{ applicantId, field: merch\|lunch\|dinner, value }` | merch respects inventory |
| `lendEquipment` / `returnEquipment` | crew, organizer | `{ itemId, teamId }` / `{ loanId, condition }` | stock cannot go negative |
| `saveDraft` / `submitProject` | team member | `{ draft }` | deadline enforced on the server clock; submit snapshots and assigns two judges |
| `setSubmissionsLocked` | organizer | `{ locked }` | |
| `setCriterion` / `setScoreNote` / `lockScore` | assigned judge | `{ projectId, criterion, value }` … | maxima 30/25/20/15/10; locked scores are immutable |
| `declareConflict` / `recuse` | assigned judge | `{ projectId, reason }` / `{ assignmentId }` | recusal reassigns when a judge is available |
| `unlockScore` | organizer | `{ scoreId, reason (≥10) }` | audited |
| `assignJudge` | organizer | `{ projectId, judgeId }` | |
| `setResultsPublished` | organizer | `{ published }` | controls what the public gallery shows |
| `createAnnouncement` | organizer | `{ title, body, audience }` | |
| `updateSettings` | organizer | `{ capacity?, merchTotal?, submissionDeadline? }` | |
| `setRole` | organizer (crew, judge) · admin (all) | `{ userId, role, grant }` | last admin cannot be removed |
| `setLifecycle` | admin | `{ to }` | valid transitions only; REGISTRATION_OPEN refused while fixtures exist |
| `purgeFixtures` | admin | `{ confirm: "DELETE FIXTURES" }` | removes fictional accounts and their data |

HTTP status: 200 success · 400 validation · 401 not signed in · 403 not allowed · 404 not found · 409 conflict
(duplicate, full, locked, capacity…) · 429 rate limited · 500 unexpected (details only in the server log).

## Read model (`state`)

Same shape as `DemoState` (`src/lib/demo/types.ts`). What each caller receives:

- **Anonymous:** submitted projects and locked score totals only after results are published (no judges, no notes, no people).
- **Applicant / builder:** own application and ticket; teammates; invitations to/from their team; opted-in,
  accepted, team-less people **in the same age band**; own team's project. Never other people's tickets or emails.
- **Crew:** accepted participants with tickets and check-in state, equipment, loans, desk log.
- **Judge:** own assignments, those projects, own scores only.
- **Organizer / admin:** everything, plus `extra.users`, `extra.consent`, audit log.
