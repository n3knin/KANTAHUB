# KantaHub — Project State & Progress Tracker

> **Live Status Tracker:** Update this file at the end of each completed milestone or environment change.

---

## 1. Current Phase & Active Step

- **Current Phase:** Phase 1 — Local Foundation & Docker Data Layer
- **Active Step:** Waiting for **Docker Desktop** setup & verification (`docker compose up -d` for Postgres 16 + Redis 7)
- **Next Approved Task (Pending Permission):** Step 2 of Phase 1 — Scaffold `backend/` starter (`package.json`, `tsconfig.json`, `.env.example`, `src/server.ts` with `GET /api/v1/health`)

---

## 2. Local Environment Snapshot

| Tool | Observed Status | Notes |
| :--- | :--- | :--- |
| **OS** | Windows | Workspace at `C:\laragon\www\KANTAHUB` |
| **Node.js** | `v22.16.0` (Installed) | Ready for backend & frontend |
| **npm** | `10.9.2` (Installed) | Ready |
| **Git** | `2.49.0.windows.1` (Installed) | Branch `main` initialized; no `origin` remote linked yet |
| **Docker Desktop** | Not detected yet in `PATH` | Needed to run `db` (Postgres 16) and `redis` (Redis 7) containers |

---

## 3. Completed Work

- [x] **Architecture & Spec Defined & Updated** ([`KANTAHUB_PROJECT.md`](file:///c:/laragon/www/KANTAHUB/KANTAHUB_PROJECT.md))
  - Removed upvote system; locked in **FIFO Song Reservation**.
  - Committed to **Node.js + TypeScript (Express + Socket.io)**.
  - Confirmed **Web App** (Host TV + Mobile QR Remote) & **YouTube-first lyrics**.
- [x] **Git Ignore Created** ([`.gitignore`](file:///c:/laragon/www/KANTAHUB/.gitignore))
- [x] **Docker Data Layer Configured** ([`docker-compose.yml`](file:///c:/laragon/www/KANTAHUB/docker-compose.yml))
  - Configured `postgres:16-alpine` (`kantahub-postgres`, port `5432`) and `redis:7-alpine` (`kantahub-redis`, port `6379`) with persistent volumes and healthchecks.
- [x] **Project Governance & Agent Customizations Created** (`AGENT_CONTEXT.md`, `PROJECT_STATE.md`, `DIRECTORY_MAP.md`, `.agents/rules/kantahub-rules.md`, and `.agents/skills/*`)

---

## 4. Roadmap Checklist

### Phase 1: Local Foundation & Docker Data Layer
- [x] Create `.gitignore` and `docker-compose.yml` (`db`, `redis`)
- [ ] Verify Docker Desktop running (`docker compose up -d` & `docker compose ps` both `healthy`)
- [ ] Initialize `backend/` (TypeScript + Express + `pg` + `ioredis`) & `GET /api/v1/health`
- [ ] Create PostgreSQL schema migration (`pg_trgm`, `songs`, `rooms`, `room_history`)
- [ ] Seed initial 50–100 embeddable Pinoy & International YouTube karaoke tracks
- [ ] Implement REST endpoints (`GET /api/v1/songs`, `GET /api/v1/songs/:id`, `POST /api/v1/rooms/create`, `GET /api/v1/rooms/:code/verify`)

### Phase 2: WebSockets & Redis FIFO Engine
- [ ] Set up Socket.io server with room channels & `host_token` validation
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
