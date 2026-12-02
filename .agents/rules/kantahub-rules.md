# KantaHub Workspace Rules

Always follow [`AGENT_CONTEXT.md`](../../AGENT_CONTEXT.md), [`PROJECT_STATE.md`](../../PROJECT_STATE.md), [`DIRECTORY_MAP.md`](../../DIRECTORY_MAP.md), and [`KANTAHUB_PROJECT.md`](../../KANTAHUB_PROJECT.md).

## Mandatory Safety & Workflow Rules

1. **Ask Before Touching Files When Unsure:** If requirements, file scope, or the next step are unclear—or if a change goes beyond the user's approved slice—STOP and ask explicit permission before creating, editing, or deleting any file.
2. **Consult State & Directory Map First:** Read `PROJECT_STATE.md` and `DIRECTORY_MAP.md` before planning work or searching for files. Never assume `[PLANNED]` files already exist.
3. **Never Touch `.env` Secrets:** Never read, modify, or print real `.env` files. Only `.env.example` templates with placeholder values may be created with user approval.
4. **Minimal Scope Only:** Implement only the exact slice requested (`1-2 only`, etc.). Do not add unsolicited features, abstractions, or refactors.
5. **Reproduce & Observe First:** When hitting a bug or container/API error, inspect logs and reproduce the issue first. Explain the cause before applying a fix.
6. **Teach Incrementally:** Because this project is for cloud/backend upskilling, explain *what* new files/commands do and *why* they matter in plain English.
7. **Keep Tracking Docs Current:** Update `PROJECT_STATE.md` and `DIRECTORY_MAP.md` after completing an approved task.

## Locked Architecture Invariants

- **Strict FIFO Queue:** Song reservation is first-come, first-served (`RPUSH` / `LPOP`). Do NOT implement upvotes or priority bumping.
- **Web App Only:** Host TV/Laptop browser + Guest Smartphone browser via QR code. No native mobile app.
- **YouTube-First Lyrics:** Embeddable YouTube karaoke videos provide on-screen lyrics; `lyrics_lrc` is optional/nullable.
- **Auth & Identity Boundaries:** Verify `host_token` on `host_action`; track guests with persistent `guest_id` (`localStorage`), not volatile `socket.id`.
- **State Separation:** Redis owns live room state, FIFO queue, and skip votes (with TTL); PostgreSQL owns durable `songs`, `rooms`, and `room_history`.
