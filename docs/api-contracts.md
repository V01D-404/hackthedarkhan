# API contracts

The existing action/read APIs are documented in [BACKEND_API.md](../BACKEND_API.md). Versioned schemas are in [openapi.json](openapi.json) and the identity TypeScript contract is in [identity-contract.ts](../src/lib/identity-contract.ts).

| Route | Authorization | Response |
| --- | --- | --- |
| `GET /api/v1/health` | Public | Boolean `ok`, HTTP 200 or 503, no-store |
| `GET /v1/health` on the API host | Public after rollout | Same health response |
| `GET /api/v1/me` on the active workspace | Current host session | Verified account state, admitted roles and MFA state, HTTP 200 or 401 |
| `GET /api/v1/notifications` | Current host session | Caller-owned notices. Default page size 20, max 50. Pass the returned `nextCursor` unchanged with the same session. |
| `PATCH /api/v1/notifications` | Current host session and same-origin mutation | JSON `{notificationId}`. Sets the first read timestamp once; unavailable IDs leave inbox state unchanged. HTTP 200, 400, 401, 403 or 429. |
| `GET /api/sso/{start,authorize,exchange}` | Valid host and verifier. Authorize also requires an eligible, verified identity session. | 303 redirect; 403 invalid or forbidden; 404 disabled or unsupported; 429 throttled |

Cookie-authenticated requests use the current workspace origin. Do not send a workspace cookie to the API hostname. Business modules continue to use their existing endpoints until their respective versioned contracts land.

Wrapped API responses return a server-generated `x-request-id` for support correlation.
