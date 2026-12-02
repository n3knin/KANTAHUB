# KantaHub — Directory Map

> **Always consult this map before locating, creating, or modifying files.**
> Items marked **[EXISTS]** are present in the repository; items marked **[PLANNED]** are future targets and must not be assumed to exist yet.

---

## Root (`C:\laragon\www\KANTAHUB`)

| Path | Status | Description |
| :--- | :---: | :--- |
| `KANTAHUB_PROJECT.md` | **[EXISTS]** | Full system blueprint, DB schema, Redis structures, WebSocket contract, Docker/Nginx configs, and roadmap. |
| `AGENT_CONTEXT.md` | **[EXISTS]** | Agent context, frozen domain invariants, and strict Do / Do-Not rules. |
| `PROJECT_STATE.md` | **[EXISTS]** | Live progress tracker, local environment snapshot, completed tasks, and next approved step. |
| `DIRECTORY_MAP.md` | **[EXISTS]** | This file—canonical map of existing and planned repository structure. |
| `.agents/rules/kantahub-rules.md` | **[EXISTS]** | Workspace rules automatically loaded by Antigravity (safety, scope, invariants). |
| `.agents/skills/fifo-queue-operations/SKILL.md` | **[EXISTS]** | Skill playbook for Redis FIFO reservation queue, `host_token`, and `guest_id` rules. |
| `.agents/skills/docker-local-verification/SKILL.md` | **[EXISTS]** | Skill playbook for starting, inspecting, and debugging Docker Compose containers. |
| `.agents/skills/incremental-feature-execution/SKILL.md` | **[EXISTS]** | Skill playbook for step-by-step cloud upskilling execution & doc syncing. |
| `.gitignore` | **[EXISTS]** | Git exclusion rules (`node_modules/`, `dist/`, `.env`, logs, OS/IDE files). |
| `docker-compose.yml` | **[EXISTS]** | Currently runs `db` (PostgreSQL 16) and `redis` (Redis 7) with persistent volumes and healthchecks. |

---

## Planned Structure (Do NOT create until explicitly approved)

```text
KANTAHUB/
├── backend/                     [PLANNED — Phase 1/2] Node.js + TypeScript + Express + Socket.io
│   ├── Dockerfile               [PLANNED — Phase 4]
│   ├── package.json             [PLANNED — Phase 1]
│   ├── tsconfig.json            [PLANNED — Phase 1]
│   ├── .env.example             [PLANNED — Phase 1]
│   └── src/
│       ├── server.ts            [PLANNED — Phase 1] Express + HTTP + Socket.io entry point
│       ├── config/              [PLANNED — Phase 1] Postgres & Redis client connections
│       ├── db/                  [PLANNED — Phase 1] SQL schema migrations & karaoke seed script
│       ├── routes/              [PLANNED — Phase 1] REST API (/health, /songs, /rooms)
│       └── sockets/             [PLANNED — Phase 2] Socket.io room & FIFO queue handlers
│
├── frontend/                    [PLANNED — Phase 3] Vite + React + TypeScript + Tailwind CSS
│   ├── Dockerfile               [PLANNED — Phase 4]
│   └── src/
│       ├── pages/HostView       [PLANNED — Phase 3] TV/Laptop display (YouTube + QR + Ticker)
│       └── pages/GuestRemote    [PLANNED — Phase 3] Mobile browser remote (Search + Reserve + FX)
│
├── nginx/                       [PLANNED — Phase 4] Reverse proxy config for AWS EC2
└── .github/workflows/           [PLANNED — Phase 4] GitHub Actions CI/CD deployment pipeline
```
