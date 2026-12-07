# Implementation progress

| Feature | Branch status |
| --- | --- |
| Workspace sessions and routing | Implemented. Controlled HTTPS tests covered MFA, one-time SSO, CSRF and session revocation. |
| Organization and event permissions | Implemented. Existing role assignments are preserved, and new scoped roles are additive. |
| Enrollment and operations | Implemented. Account registration and event enrollment have separate controls. Public enrollment requires owner approval. |
| Judge OS and Mentor OS | Implemented. Regression coverage includes result publication, score locking and concurrent booking. |
| Persistent chat and moderation | Implemented with authenticated SSE. File attachments remain pending. |
| Personal notifications | Versioned inbox, authenticated inbox SSE, delivery preferences and retry queue implemented. Scheduled delivery and mailbox verification remain pending. |
| Live stage and status | Server clock, presentation queue, announcements and published status history implemented. Stage, progress and mentorship feeds have SSE. Automated monitoring and result push remain pending. |
| Release | Isolated Preview and migrations verified. Complete database transport verification and production recovery rehearsal remain release gates. |

## Phase 2 branch verification

- Kept workspace SSO from PR #6, added compatibility routing for the organizer hostname and admin entry proposed in PR #5, and retained the provider's apex-to-www canonical route.
- Added incremental migrations 0010–0017. Regression coverage includes tenant isolation, role revocation, concurrent enrollment and check-in, immutable submission versions, and certificate verification.
- The operator checkpoint records hosted evidence. See [frontend integration](../frontend-integration.md), [API contracts](../api-contracts.md), [OpenAPI](../openapi.json), and [realtime contracts](../realtime-contracts.md) for supported interfaces.

## Release preparation

- Private PNG chat attachments run through existing channel authorization and migrations 0018–0019. Results have a public SSE publication event with no rankings or judge data in the stream.
- Backend operations exposes bearer-protected component probes and runs delivery through the existing protected worker. The scheduled workflow activates on the approved default branch once operator settings are configured.
- Still gated by hosted verification are database transport on both legs, authenticated staging journeys, a production backup and isolated restore, registrar changes, a real controlled mailbox and scheduler activation. See [operations release](operations-release.md).
