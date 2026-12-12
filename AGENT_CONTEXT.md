dhsbdbd # KantaHub — Agent Context & Architecture Reference

> **Source of Truth for Autonomous and Pair-Programming Agents.**
> This document defines architectural boundaries, queue/data invariants, cloud learning workflows, and strict Do / Do-Not rules for the `KANTAHUB` repository.

---

## 1. System Overview & Learning Mission

**KantaHub** is a distributed, multi-device smart videoke & real-time song reservation web application (PWA-ready website).

- **Primary Goal:** Hands-on upskilling in **Backend Engineering, Docker, Redis, PostgreSQL, Nginx, and Cloud Computing (AWS EC2)** by building and deploying step by step.
- **Backend API & Real-Time:** Node.js + TypeScript (Express + Socket.io).
- **In-Memory State & Queue:** Redis 7 (FIFO queue, room state, skip votes, TTL auto-expiry).
- **Persistent Database:** PostgreSQL 16 with `pg_trgm` trigram search indexing.
- **Frontend Clients (Planned Phase 3):** Vite + React + TypeScript + Tailwind CSS (one web app with Host TV view + Guest Mobile QR Remote view).
- **Infrastructure & Deployment:** Docker & Docker Compose, Nginx Reverse Proxy (HTTP + WebSocket upgrades + SSL), AWS EC2 (Ubuntu Linux), GitHub Actions CI/CD.

---

## 2. Frozen Core Rules & Domain Invariants

These design decisions are **locked in**. Do not re-introduce removed features or alter core flows without explicit developer approval:

1. **Web Application (No Native App):**
   - KantaHub runs entirely in web browsers (Host TV/Laptop browser + Guest Smartphone browsers via QR code). Zero app-store installation required.
2. **Strict FIFO Song Reservation (No Upvotes):**
   - Queue ordering is **strictly first-come, first-served (`RPUSH` / `LPOP`)**.
   - Upvoting/bumping songs is **removed** and must NOT be added.
   - Guests can **reserve** a song and **cancel their own** queued reservation.
3. **YouTube-First Lyrics Strategy:**
   - Karaoke playback uses embeddable YouTube karaoke videos, which already contain burned-in lyrics on screen.
   - `lyrics_lrc` in PostgreSQL is **optional / nullable** and not required for MVP.
4. **Backend-First Execution Order:**
   - Build and verify **Docker Data Layer $\to$ Backend REST API $\to$ Socket.io + Redis Engine** before building the React frontend.
5. **Identity & Authorization Boundaries:**
   - **Host Controls (`host_action`):** Must verify `host_token` generated at room creation (`POST /api/v1/rooms/create`). Guests must never be able to trigger play/pause/next as host.
   - **Guest Identity (`guest_id`):** Guests are identified by a persistent `guest_id` (stored in phone `localStorage`), NOT volatile `socket.id`, so mobile screen-locks/reconnects cannot duplicate skip votes or lose reservation ownership.
6. **Data Layer Separation:**
   - **Redis** owns live ephemeral session state (`room:<code >:state`, `room:<code>:queue`, `room:<code>:skip_votes`) with automatic TTL expiration (e.g., 24h).
   - **PostgreSQL** owns durable data (`songs` catalog, `rooms`, `room_history`). Do not write to PostgreSQL on every queue reorder/skip vote.

---

## 3. Reference Documents (Read Before Acting)

| Document | Purpose |
| :--- | :--- |
| [`PROJECT_STATE.md`](file:///c:/laragon/www/KANTAHUB/PROJECT_STATE.md) | Current phase, completed tasks, environment status, blockers, and next approved step. |
| [`DIRECTORY_MAP.md`](file:///c:/laragon/www/KANTAHUB/DIRECTORY_MAP.md) | Exact map of existing and planned files/folders. Prevents guessing paths. |
| [`KANTAHUB_PROJECT.md`](file:///c:/laragon/www/KANTAHUB/KANTAHUB_PROJECT.md) | Full technical specification (architecture diagram, SQL schema, Redis keys, WebSocket events, REST endpoints, Docker/Nginx configs). |

---

## 4. Strict Constraints — What To Do & What NOT To Do

### What To Do (Mandatory)
1. **Consult `PROJECT_STATE.md` & `DIRECTORY_MAP.md` First:** Always check the current project state and existing file tree before planning or proposing edits.
2. **Ask Permission Before Touching Files:** When confused, uncertain, or when a step goes beyond what the user explicitly approved, **STOP and ask for explicit permission** before creating, editing, or deleting any file.
3. **Never Assume — Ask When Unclear:** If requirements, naming, behavior, or deployment choices are ambiguous, stop and ask clarifying questions rather than guessing.
4. **Keep Scope Strictly Minimal:** Deliver **only** the exact slice requested (e.g., if asked for items `1-2 only`, create only items 1–2). No unsolicited files, extra abstractions, or unrequested refactoring.
5. **Teach & Explain Incrementally:** Because this project is for cloud/backend upskilling, briefly explain *what* a config/command/file does and *why* it matters before or right after creating it—avoid overwhelming dumps.
6. **Test / Reproduce First on Bugs:** When an error or bug occurs (Docker, DB, Redis, WebSocket, API), reproduce and inspect logs/output first, explain the root cause, and confirm before applying a fix.
7. **Keep Docs Synchronized:** Whenever an approved milestone/file set is added or completed, update `PROJECT_STATE.md` and `DIRECTORY_MAP.md` to reflect reality.

### What NOT To Do (Strictly Forbidden)
1. **Never Edit or Expose `.env` Secrets:** AI agents must **never** read, modify, or commit real `.env` secrets or credentials (only `.env.example` templates with placeholder values may be created with approval).
2. **Never Re-Introduce Upvotes or Complex Scope:** Do not add upvote sorting, user accounts/passwords, or paid/proprietary services unless explicitly requested.
3. **Never Touch Unrelated Files:** Do not modify files outside the current approved task.
4. **Never Silently Skip Broken Healthchecks or Tests:** Do not fake test results, bypass container healthchecks, or claim a command/container works without actually observing it pass.
5. **Never Push to GitHub or Provision Cloud Resources Without Asking:** All `git push`, AWS provisioning, or destructive Docker commands (`docker compose down -v` which deletes volumes) require explicit user confirmation.
