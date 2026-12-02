---
name: fifo-queue-operations
description: >-
  Enforces KantaHub's Redis FIFO song reservation queue, host_token authorization,
  and persistent guest_id invariants. Use when implementing or modifying room
  queue endpoints, Socket.io handlers, or Redis data structures.
---

# FIFO Queue & Room State Operations

Use this playbook whenever touching song reservation, skipping, playback control, or Redis state.

## Invariants

1. **FIFO Only:** Append new reservations with Redis `RPUSH` (`room:<code>:queue`) and advance with `LPOP`. Never sort by upvotes or add priority bumping.
2. **Host Authorization:** Any `host_action` (`play`, `pause`, `next`) or host-level queue removal must validate `host_token` against the room's stored token.
3. **Persistent Guest Identity:** Track `guest_id` (generated on the phone and persisted in `localStorage`) for:
   - Cancelling a guest's own reservation (`cancel_reservation` verifies `item.guest_id === payload.guest_id`, unless overridden by valid `host_token`).
   - Deduplicating `vote_skip` via Redis `SADD` on `room:<code>:skip_votes`.
4. **TTL Hygiene:** Refresh a 24-hour TTL (`EXPIRE`) on `room:<code>:state`, `room:<code>:queue`, and `room:<code>:skip_votes` on room activity so abandoned rooms auto-clean.
5. **History Logging:** When a song finishes or advances via `next`, persist the completed play to PostgreSQL `room_history` without blocking real-time queue broadcast.

## Verification

- Confirm two concurrent reservations preserve exact insertion order (`LRANGE`).
- Confirm a guest cannot trigger `host_action` without a valid `host_token`.
- Confirm duplicate `vote_skip` from the same `guest_id` (even across reconnects) does not increment `skip_count`.
