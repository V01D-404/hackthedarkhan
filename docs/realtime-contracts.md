# Realtime contracts

Chat uses a same-origin authenticated server-sent event stream. Open `EventSource('/api/v2/chat/stream?channelId=' + encodeURIComponent(id))` from the active workspace. The server checks ACL and session before opening and on each heartbeat. The stream carries invalidation metadata only.

| Event | Payload | Client behavior |
| --- | --- | --- |
| `revision` | `{revision: number}` | Refresh authorized message history and presence, including recent rows that may have been moderated or reacted to |
| `closed` | `{}` | Close the EventSource, refresh identity or show lost access |
| Stream disconnect | No payload | Browser reconnects after the retry period. Every connection rechecks access |

Revisions are scoped to one channel. Incremental reads using `after` do not erase an already rendered moderated message. Refetch the current window on invalidation. Use same-origin credentials. Underlying V2 chat tables stay private; this transport does not add Supabase Realtime publications or client database credentials.

For presence, send a heartbeat around every 30 seconds and a `typing:true` heartbeat at most every four seconds while typing. A presence record expires 45 seconds after its last update, and the typing marker expires after six seconds. Presence reads return the current authorized roster.

## Other V2 polling contracts

Poll `GET /api/v2/events/{eventId}/live` for public clock and phase, `live-operations` for scoped counters, `mentor-bookings` for the caller's authorized queue, and `GET /api/v1/notifications` for the inbox. Result publication becomes visible at `GET /api/v2/events/{eventId}/results?roundId=…`. Direct push for these other modules is pending.
