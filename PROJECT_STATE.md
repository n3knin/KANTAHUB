# KantaHub — Project State & Progress Tracker

> **Live Status Tracker:** Update this file at the end of each completed milestone or environment change.

---

## 1. Current Phase & Active Step

- **Current Phase:** Phase 2 — WebSockets & Redis FIFO Engine
- **Active Step:** Socket.io attached to `server.ts` with `join_room` / `room_sync` / `room_stats` — install `socket.io` + `socket.io-client` and test connection
- **Next Approved Task (Pending Permission):** Phase 2 Step 2 — Redis FIFO queue service (`reserve_song`, `cancel_reservation`, `host_action`, `vote_skip`, `trigger_fx`) + multi-client Socket.io test script

---

## 2. Local Environment Snapshot

| Tool               | Observed Status                | Notes                                                     |
| :----------------- | :----------------------------- | :-------------------------------------------------------- |
| **OS**             | Windows                        | Workspace at `C:\laragon\www\KANTAHUB`                    |
| **Node.js**        | `v22.16.0` (Installed)         | Ready for backend & frontend                              |
| **npm**            | `10.9.2` (Installed)           | Ready                                                     |
| **Git**            | `2.49.0.windows.1` (Installed) | Branch `main` initialized; no `origin` remote linked yet  |
| **Docker Desktop** | Running (WSL 2 + Ubuntu)       | `kantahub-postgres` & `kantahub-redis` verified `healthy` |

---

## 3. Completed Work

- [x] **Architecture & Spec Defined & Updated** ([`KANTAHUB_PROJECT.md`](file:///c:/laragon/www/KANTAHUB/KANTAHUB_PROJECT.md))
  - Removed upvote system; locked in **FIFO Song Reservation**.
  - Committed to **Node.js + TypeScript (Express + Socket.io)**.
  - Confirmed **Web App** (Host TV + Mobile QR Remote) & **YouTube-first lyrics**.
- [x] **Git Ignore Created** ([`.gitignore`](file:///c:/laragon/www/KANTAHUB/.gitignore))
- [x] **Docker Data Layer Configured** ([`docker-compose.yml`](file:///c:/laragon/www/KANTAHUB/docker-compose.yml))
  - Configured `postgres:16-alpine` (`kantahub-postgres`, host port `5433` $\to$ `5432`) and `redis:7-alpine` (`kantahub-redis`, port `6379`) with persistent volumes and healthchecks.
- [x] **Backend Starter Verified** ([`backend/src/server.ts`](file:///c:/laragon/www/KANTAHUB/backend/src/server.ts))
  - Express + TypeScript running on port `4000`; `GET /api/v1/health` verified `"status": "ok"` (`postgres: "up"`, `redis: "up"`).
- [x] **Project Governance & Agent Customizations Created** (`AGENT_CONTEXT.md`, `PROJECT_STATE.md`, `DIRECTORY_MAP.md`, `.agents/rules/kantahub-rules.md`, and `.agents/skills/*`)

---

## 4. Roadmap Checklist

### Phase 1: Local Foundation & Docker Data Layer

- [x] Create `.gitignore` and `docker-compose.yml` (`db`, `redis`)
- [x] Verify Docker Desktop running (`docker compose up -d` & `docker compose ps` both `healthy`)
- [x] Initialize `backend/` (TypeScript + Express + `pg` + `ioredis`) & verify `GET /api/v1/health`
- [x] Create PostgreSQL schema migration (`pg_trgm`, `songs`, `rooms`, `room_history`)
- [x] Seed initial Pinoy & International YouTube karaoke tracks (15 starter tracks)
- [ ] Verify REST endpoints (`GET /api/v1/songs`, `GET /api/v1/songs/:id`, `POST /api/v1/rooms/create`, `GET /api/v1/rooms/:code/verify`)

### Phase 2: WebSockets & Redis FIFO Engine

- [x] Set up Socket.io server with room channels, `join_room`, `room_sync`, & `host_token` validation
- [ ] Implement Redis FIFO reservation queue (`reserve_song`, `cancel_reservation`, `next`, `vote_skip`)
- [ ] Implement soundboard FX broadcast (`trigger_fx` $\to$ `play_sound_fx` to host)
- [ ] Test multi-client WebSocket flow via automated/CLI test script

### Phase 3: Web Clients (Host TV & Mobile Remote)

- [ ] Initialize `frontend/` (Vite + React + TypeScript + Tailwind CSS)
- [ ] Build Host TV view (YouTube player, QR code, Now Singing banner, FIFO ticker, soundboard audio)
- [ ] Build Mobile Remote view (nickname `localStorage`, search, Reserve button, queue status, cancel own song, FX buttons)

### Phase 4: Cloud & DevOps Deployment (Docker $\to$ AWS EC2)

- [ ] Write production `Dockerfile`s for `backend/` and `frontend/` + add `api` & `web` to `docker-compose.yml`
- [ ] Verify full stack locally with `docker compose up --build`
- [ ] Provision AWS EC2 (Ubuntu), configure Security Groups (`22`, `80`, `443`) & swap space
- [ ] Configure Nginx reverse proxy (WebSocket upgrades) + SSL (Certbot)
- [ ] Set up GitHub Actions CI/CD workflow
