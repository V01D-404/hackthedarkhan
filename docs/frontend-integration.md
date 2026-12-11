# Claude Code integration

| Workspace | Host | Current integration |
| --- | --- | --- |
| Public | `hackthedarkhan.xyz` | Existing pages and `GET /api/ops/public` |
| Identity | `login.hackthedarkhan.xyz` | Existing login and account pages, legacy `/api/auth/{op}`, and portal handoff |
| Participant | `app.hackthedarkhan.xyz` | `/workspace`, existing state, actions, enrollment and uploads. Use the versioned personal notifications inbox and its authenticated EventSource |
| Admin | `admin.hackthedarkhan.xyz` | Existing `/organizer/control` reserved for admitted admins on this host |
| Organizer | `organization.hackthedarkhan.xyz` | `/organizer`, existing organizer reads and authorized actions |
| Judge | `judge.hackthedarkhan.xyz` | `/judge`, existing assigned-project reads and actions |
| Mentor | `mentor.hackthedarkhan.xyz` | Booking and assignment contracts pending |
| Community | `community.hackthedarkhan.xyz` | Scoped chat and moderation APIs are available on the infrastructure branch. Existing moderated Q&A remains available on the participant site. |
| Live | `live.hackthedarkhan.xyz` | Existing public `/stage` and public event reads |
| Status | `status.hackthedarkhan.xyz` | Health JSON at `/`. Incident UI and backend pending. |

Use full browser navigation to a workspace's `/api/sso/start` for cross-origin sign-in. Preserve the validated `/sso/continue` return path on the identity host through any verification or MFA UX. Explicitly handle 401, 403 and 429. Avoid persisting the handoff verifier or code in browser storage. Relative requests to `/api/v1/me` use the workspace cookie automatically. Account credentials and MFA changes live on the identity host. After logout, reload identity state before rendering privileged operations.

Continue using existing upload endpoints with the workspace cookie. No direct browser Storage key or signed upload URL is supplied by this patch. For existing payloads see [BACKEND_API.md](../BACKEND_API.md). The [versioned contract](api-contracts.md) and [Realtime status](realtime-contracts.md) identify the supported surfaces. Production release needs browser verification of email verification, Google callback, TOTP and link navigation across real TLS hosts.

## Scoped OS V2

Read `GET /api/v2/os/me` after account sign-in. Workspace requests use same-origin cookies and HTTPS on hosted deployments. A scoped grant can be present with `active: false` until the current session passes MFA. Legacy grants and the 2027 experience use the existing APIs. Scoped roles for new events are consumed by these V2 APIs on the participant workspace, which already supports repository-managed identity.

New events begin in `CONCEPT`. A founder can approve an enrollment form, then start registration after `INTERNAL_TESTING`. Both the environment enrollment gate and the event form and phase gates apply to public applications. Render adult eligibility and policy acceptance from the server contract. The existing 2027 guardian consent path remains available through the legacy UI.

Fetch and save the current form revision. Handle `409 stale_revision` by reloading before resubmitting. Team invitations bind to an account ID. Advisory client controls can hide unavailable actions while unauthorized server requests still return an error. When a grant changes, the affected account must sign in again.

Participants save a draft with its current revision. Submit the exact revision and render immutable submission history. Judge assignments pin a submitted revision and return that snapshot with the rubric. Score integers from 0 to 10, finalize explicitly, and render the published ranking from the public results endpoint. Ranking scores use integer basis points out of 10,000.

Mentor dates are ISO 8601 timestamps. An admitted team captain requests an available slot, then the assigned mentor confirms and records completion. Poll the booking queue from the active workspace. Scheduled conflicts return `409 schedule_conflict`. Public live time returns `serverNow` and `countdownTo`; derive a local clock offset from that response and refresh periodically. The check-in API consumes a ticket token, and certificate verification exposes only the event and issuance time.

See [routes and authorization](api-contracts.md), the [OpenAPI schema](openapi.json), and [shared validation types](../src/lib/os-contract.ts). Chat and channel-scoped streaming use the contract below. Email retries and automated status incidents remain unavailable.


## Chat integration

Use `/api/v2/chat/channels?eventId=...`, omitting `eventId` for the global lobby. Chat participation is limited to approved adults in the new enrollment flow. Moderators use their scoped controls. Team history requires current team membership, and track history requires an explicit track grant. The existing minor-safe Q&A path remains separate.

Fetch `messages?channelId=...` for the latest 50 messages in chronological order and `after=<lastMessageId>` for forward catch-up. Render message and notification strings as plain text. Threads follow `replyTo`, and reactions arrive with count and the active account's selection. Send a read receipt with `through` equal to the highest seen message ID. Use the [Realtime contract](realtime-contracts.md) for presence and stream invalidation.

## Live operations and email preferences

Render the public stage from `GET /api/v2/events/{eventId}/stage`. It includes the event clock and the visible presentation queue and announcements. Privileged stage editors use `/stage-items`. Only one presentation is live at a time.

Use `GET /api/v2/status` for published incident history and the database availability signal. Monitor HTTP 503 separately from a published incident. Send `{email:true}` or `{email:false}` to `PUT /api/v2/notification-preferences`. Operational mail is opt-in, and the existing in-app notification inbox remains available. Sender verification, controlled mailbox testing and production worker scheduling are release checks.

Use [event SSE feeds](realtime-contracts.md#event-feeds) to refresh the public stage, scoped live operations counters and mentorship queue. Feed events carry no resource data.

For a visible message with `hasAttachment:true`, request `GET /api/v2/chat/attachments/{messageId}?channelId=...` using same-origin credentials. To upload, first send the message through the existing JSON API, then POST the raw PNG bytes using the returned message ID. The user must be the message author. Read attachments through the application API. No direct storage URLs or credentials are required. Refetch the current chat window after an attachment revision.

The judging view may subscribe to the [results SSE feed](realtime-contracts.md#event-feeds) with an event ID and round ID. On `results-published`, refetch the public results resource.
