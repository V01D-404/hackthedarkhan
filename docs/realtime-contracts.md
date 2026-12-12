# Realtime contracts

Chat uses a same-origin authenticated server-sent event stream. Open `EventSource('/api/v2/chat/stream?channelId=' + encodeURIComponent(id))` from the active workspace. The server checks ACL and session before opening and on each heartbeat. The stream carries invalidation metadata only.

| Event | Payload | Client behavior |
| --- | --- | --- |
| `revision` | `{revision: number}` | Refresh authorized message history and presence, including recent rows that may have been moderated or reacted to |
| `closed` | `{}` | Close the EventSource, refresh identity or show lost access |
| Stream disconnect | No payload | Browser reconnects after the retry period. Every connection rechecks access |

Revisions are scoped to one channel. Incremental reads using `after` do not erase an already rendered moderated message. Refetch the current window on invalidation. Use same-origin credentials. Underlying V2 chat tables stay private; this transport does not add Supabase Realtime publications or client database credentials.

For presence, send a heartbeat around every 30 seconds and a `typing:true` heartbeat at most every four seconds while typing. A presence record expires 45 seconds after its last update, and the typing marker expires after six seconds. Presence reads return the current authorized roster.

## Personal notification inbox

Open `new EventSource('/api/v1/notifications/stream')` on the signed-in host. On `changed` with an empty JSON object, refetch `GET /api/v1/notifications` starting at the first page. A connection sends the initial event and invalidates when the caller's inbox changes, including when items are marked read. Use the first event after every reconnect to refresh any missed changes. Invalidation does not carry notification text, IDs or counts. Other accounts' changes do not invalidate this inbox. On `closed`, close the source and refresh identity. Anonymous connections receive HTTP 401, cross-site connections receive 403, and connection rate limits return 429.

## Event feeds

Open `EventSource('/api/v2/events/' + encodeURIComponent(eventId) + '/stream/' + feed)` from the active host. On the first connection and after a visible change, the server sends `changed` with `{}`. Refetch the matching resource rather than deriving state from the stream. A `closed` event requires closing the source and refreshing the resource or session.

| Feed | Refetch | Access |
| --- | --- | --- |
| `stage` | `GET /api/v2/events/{eventId}/stage` | Same-origin public stream for visible live or completed events. Countdown time is server-authoritative; ongoing time alone does not invalidate the feed. |
| `live-operations` | `GET /api/v2/events/{eventId}/live-operations` | Host session and `live.manage` for the event. |
| `mentor-bookings` | `GET /api/v2/events/{eventId}/mentor-bookings` | Host session. The feed mirrors the same scope as the mentor queue endpoint. |

For results, open `/api/v2/events/{eventId}/stream/results?roundId=…`. The public `results-published` event contains `{eventId,roundId,publishedAt}` after the round is published, including on reconnect. `publishedAt` is an ISO 8601 timestamp. An unpublished or unknown round emits the same heartbeat with no publication details. Refetch `GET /api/v2/events/{eventId}/results?roundId=…` to obtain the published snapshot.
