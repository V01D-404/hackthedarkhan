# API contracts

The existing action/read APIs are documented in [BACKEND_API.md](../BACKEND_API.md). Versioned schemas are in [openapi.json](openapi.json) and the identity TypeScript contract is in [identity-contract.ts](../src/lib/identity-contract.ts).

| Route | Authorization | Response |
| --- | --- | --- |
| `GET /api/v1/health` | Public | Boolean `ok`, HTTP 200 or 503, no-store |
| `GET /v1/health` on the API host | Public after rollout | Same health response |
| `GET /api/v1/me` on the active workspace | Current host session | Verified account state, admitted roles and MFA state, HTTP 200 or 401 |
| `GET /api/v1/notifications` | Current host session | Caller-owned notices. Default page size 20, max 50. Pass the returned `nextCursor` unchanged with the same session. |
| `PATCH /api/v1/notifications` | Current host session and same-origin mutation | JSON `{notificationId}`. Sets the first read timestamp once; unavailable IDs leave inbox state unchanged. HTTP 200, 400, 401, 403 or 429. |
| `GET /api/v1/notifications/stream` | Current host session, same-origin connection | SSE `changed` and `closed` events carry `{}`. Refetch the inbox on `changed`. HTTP 200, 401, 403 or 429. |
| `GET /api/sso/{start,authorize,exchange}` | Valid host and verifier. Authorize also requires an eligible, verified identity session. | 303 redirect; 403 invalid or forbidden; 404 disabled or unsupported; 429 throttled |

Cookie-authenticated requests use the current workspace origin. Do not send a workspace cookie to the API hostname. Business modules continue to use their existing endpoints until their respective versioned contracts land.

Wrapped API responses return a server-generated `x-request-id` for support correlation.

## OS V2 endpoints

Prefix event routes with `/api/v2/events/{eventId}/`. All state changes require the current authenticated same-origin session. Verified email applies to every authenticated V2 route. Staff permissions additionally require TOTP in the current session. Write requests use JSON except ticket creation. Reads return `{ok:true,item}` or `{ok:true,items}` unless specified. All response schemas, route parameters, query parameters, and JSON bodies are in [openapi.json](openapi.json).

| Path | Method | Authorization and response |
| --- | --- | --- |
| `/api/v2/os/me` | GET | Verified identity and own scoped grants |
| `/api/v2/os/organizations` | GET, POST | Visible organizations or founder/Super Admin creation |
| `/api/v2/os/events` | GET, POST | Visible events or organization-scoped creation |
| `/api/v2/os/roles` | GET, POST, DELETE | Scope role manager, narrower role delegation rules for writes |
| `/api/v2/os/audit` | GET | Audit rows limited to the managed scope |
| `enrollment` | GET | Public form only while both enrollment gates and registration phase are open |
| `form` | GET, PUT | Enrollment manager. Opening requires Founder |
| `application` | GET, PUT | Own application and verified adult submission |
| `applications` | GET, PUT | Event enrollment manager. Lists status without answers unless `userId` selects one record |
| `teams` | GET, POST | Accepted participant. Reads own team and recruitment listings |
| `team-invitations` | GET, POST, PUT | Targeted inbox, captain invitation, or invitee decision |
| `project` | GET, PUT | Accepted team member. Uses optimistic draft revisions |
| `tasks` | GET, PUT | Accepted project team member. Task or milestone |
| `submission-controls` | PUT | Event manager. Deadline and submission approval |
| `submissions` | GET, POST | Accepted team member. Immutable revision snapshots |
| `rounds` | GET, POST, PUT | Judging manager. Publishing requires scoped role-management authority |
| `assignments` | GET, POST | Judging manager. No private notes in this roster |
| `judge-work` | GET, PUT | Assigned and currently authorized judge |
| `conflicts` | POST | Assigned judge recusal |
| `corrections` | POST | Judging manager requests re-evaluation before publication |
| `results` | GET | Published round only. Rank, project ID, title, score and count |
| `mentors` | GET, PUT | Event member/captain reads, scoped mentor edits their own profile |
| `mentor-slots` | GET, POST | Event member/captain reads, scoped mentor adds non-overlapping future slot |
| `mentor-bookings` | GET, POST, PUT | Scoped private queue, captain request, mentor confirmation and completion, captain feedback |
| `live` | GET, PUT | Public during live/completed phase, event operations manager writes |
| `live-operations` | GET | Event operations manager. Counts only |
| `ticket` | GET, POST | Own accepted participant ticket |
| `check-in` | POST | Event scanner role while live. Repeated scans return `changed:false` |
| `certificate` | GET, PUT | Own certificate read, event manager issuance/revocation after event completion |
| `certificate-validation` | GET | Public code verification. Returns event and issuance time without personal identity |

`nextCursor` appears on organization, event, role, application and recruitment listing responses. Dates serialize in ISO 8601. Error payloads keep the V1 shape with bilingual `message` and request ID response header.


## Chat endpoints

All paths use `/api/v2/chat/` and repository-managed authentication. Stream subscription checks use the same ACL as history.

| Path | Method | Access |
| --- | --- | --- |
| `channels` | GET, POST | Authorized listings, moderator creates scoped channels, captain creates a team channel |
| `messages` | GET, POST | Authorized history and message creation. Announcements require moderator posting permission |
| `reactions`, `read` | PUT | Visible message reaction and monotonic read cursor |
| `reports` | GET, POST | Moderator queue and participant report |
| `moderation` | PUT | Scope moderator can hide a message, dismiss a report or set a channel mute |
| `track-access` | PUT | Scope moderator grants or removes track membership for an enrolled adult |
| `presence` | GET, PUT | Authorized roster and periodic presence/typing updates |
| `stream` | GET | SSE revisions and stream-close signals. Message payloads remain on authenticated HTTP reads |

## Live operations and notification delivery

| Path | Method | Access |
| --- | --- | --- |
| `/api/v2/events/{eventId}/stage` | GET | Public event clock, announcements and presentation queue, limited to live or completed events |
| `/api/v2/events/{eventId}/stage-items` | GET, PUT | Event live-operations permission. Selecting a new live presentation completes the current one atomically |
| `/api/v2/status` | GET, PUT | Public database status and published incident history. Founder or Super Admin writes |
| `/api/v2/notification-preferences` | GET, PUT | Own operational email preference. Default is off |
| `/api/internal/notification-delivery` | POST | Operator-owned worker protected by a deployment secret. Sends bounded opt-in batches. Absent configuration returns 404 |

The worker keeps SMTP as the preferred configured transport. It retries explicit transient failures and stops on ambiguous SMTP outcomes. Resend retries reuse a stable provider idempotency key. Scope-controlled team invitations and mentorship generate notifications. Chat mentions remain inbox-only. No provider or delivery schedule is enabled through these routes by default.

Event SSE endpoints at `GET /api/v2/events/{eventId}/stream/{feed}` mirror the stage, live operations, or mentor booking read authorization. The [realtime contract](realtime-contracts.md#event-feeds) specifies feed values, authorization and refetch endpoints.

Chat messages include `hasAttachment`. The author may add one PNG to their own visible message with `POST /api/v2/chat/attachments/{messageId}?channelId=...`, a raw `image/png` body and a same-origin session. Maximum 512 KiB and 1024 pixels on each side. Success is HTTP 201 with `{ok:true,item:{messageId}}`. Duplicate uploads return 409, oversized input returns 413 and invalid images return 415. `GET` on the same path serves private PNG bytes with `Cache-Control: private, no-store`. Current channel membership is checked on each request. A hidden message, missing attachment or inaccessible channel returns 404.

For a public judging round, subscribe to the `results` event feed with `roundId`. The `results-published` event announces an available public snapshot, without scores or private judging data. See [realtime contracts](realtime-contracts.md#event-feeds).
