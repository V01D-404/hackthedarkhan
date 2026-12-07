# Claude Code integration

| Workspace | Host | Current integration |
| --- | --- | --- |
| Public | `hackthedarkhan.xyz` | Existing pages and `GET /api/ops/public` |
| Identity | `login.hackthedarkhan.xyz` | Existing login and account pages, legacy `/api/auth/{op}`, and portal handoff |
| Participant | `app.hackthedarkhan.xyz` | `/workspace`, existing state, actions, enrollment and uploads. Use the versioned personal notifications inbox |
| Admin | `admin.hackthedarkhan.xyz` | Existing `/organizer/control` reserved for admitted admins on this host |
| Organizer | `org.hackthedarkhan.xyz` | `/organizer`, existing organizer reads and authorized actions |
| Judge | `judge.hackthedarkhan.xyz` | `/judge`, existing assigned-project reads and actions |
| Mentor | `mentor.hackthedarkhan.xyz` | Booking and assignment contracts pending |
| Community | `community.hackthedarkhan.xyz` | Realtime chat and moderation contracts pending. Existing moderated Q&A remains available on the participant site. |
| Live | `live.hackthedarkhan.xyz` | Existing public `/stage` and public event reads |
| Status | `status.hackthedarkhan.xyz` | Health JSON at `/`. Incident UI and backend pending. |

Use full browser navigation to a workspace's `/api/sso/start` for cross-origin sign-in. Preserve the validated `/sso/continue` return path on the identity host through any verification or MFA UX. Explicitly handle 401, 403 and 429. Avoid persisting the handoff verifier or code in browser storage. Relative requests to `/api/v1/me` use the workspace cookie automatically. Account credentials and MFA changes live on the identity host. After logout, reload identity state before rendering privileged operations.

Continue using existing upload endpoints with the workspace cookie. No direct browser Storage key or signed upload URL is supplied by this patch. For existing payloads see [BACKEND_API.md](../BACKEND_API.md). The [versioned contract](api-contracts.md) and [Realtime status](realtime-contracts.md) identify the supported surfaces. Production release needs browser verification of email verification, Google callback, TOTP and link navigation across real TLS hosts.
