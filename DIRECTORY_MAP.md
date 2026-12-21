# KantaHub — Directory Map

> **Always consult this map before locating, creating, or modifying files.**
> Items marked **[EXISTS]** are present in the repository; items marked **[PLANNED]** are future targets and must not be assumed to exist yet.

---

## Root (`C:\laragon\www\KANTAHUB`)

| Path                                                    |    Status    | Description                                                                                                |
| :------------------------------------------------------ | :----------: | :--------------------------------------------------------------------------------------------------------- |
| `KANTAHUB_PROJECT.md`                                   | **[EXISTS]** | Full system blueprint, DB schema, Redis structures, WebSocket contract, Docker/Nginx configs, and roadmap. |
| `AGENT_CONTEXT.md`                                      | **[EXISTS]** | Agent context, frozen domain invariants, and strict Do / Do-Not rules.                                     |
| `PROJECT_STATE.md`                                      | **[EXISTS]** | Live progress tracker, local environment snapshot, completed tasks, and next approved step.                |
| `DIRECTORY_MAP.md`                                      | **[EXISTS]** | This file—canonical map of existing and planned repository structure.                                      |
| `.agents/rules/kantahub-rules.md`                       | **[EXISTS]** | Workspace rules automatically loaded by Antigravity (safety, scope, invariants).                           |
| `.agents/skills/fifo-queue-operations/SKILL.md`         | **[EXISTS]** | Skill playbook for Redis FIFO reservation queue, `host_token`, and `guest_id` rules.                       |
| `.agents/skills/docker-local-verification/SKILL.md`     | **[EXISTS]** | Skill playbook for starting, inspecting, and debugging Docker Compose containers.                          |
| `.agents/skills/incremental-feature-execution/SKILL.md` | **[EXISTS]** | Skill playbook for step-by-step cloud upskilling execution & doc syncing.                                  |
| `.gitignore`                                            | **[EXISTS]** | Git exclusion rules (`node_modules/`, `dist/`, `.env`, logs, OS/IDE files).                                |
| `docker-compose.yml`                                    | **[EXISTS]** | Currently runs `db` (PostgreSQL 16) and `redis` (Redis 7) with persistent volumes and healthchecks.        |

---

## Planned Structure (Do NOT create until explicitly approved)

```text
KANTAHUB/
├── backend/                     [EXISTS] Node.js + TypeScript + Express API
│   ├── Dockerfile               [PLANNED — Phase 4]
│   ├── package.json             [EXISTS] Backend dependencies & scripts (dev, build, start)
│   ├── tsconfig.json            [EXISTS] TypeScript compiler settings
│   ├── .env.example             [EXISTS] Safe environment variable template (copy to .env locally)
│   └── src/
│       ├── server.ts            [EXISTS] Express entry point with GET /api/v1/health (Postgres + Redis check)
│       ├── config/              [EXISTS]
│       │   └── clients.ts       [EXISTS] Shared PostgreSQL Pool & Redis client instances
│       ├── db/                  [EXISTS]
│       │   ├── schema.sql       [EXISTS] pg_trgm extension, songs, rooms, room_history tables & GIN indexes
│       │   └── seed.ts          [EXISTS] Idempotent schema runner & starter karaoke catalog seeder
│       ├── services/            [EXISTS]
│       │   ├── songService.ts   [EXISTS] PostgreSQL song search (pg_trgm) & get-by-ID
│       │   ├── roomService.ts   [EXISTS] Room creation, host_token generation, Redis state init & verify
│       │   └── queueService.ts  [EXISTS] Redis FIFO queue (RPUSH/LPOP/LREM), skip votes (SADD), & room_history
│       ├── controllers/         [EXISTS]
│       │   ├── songController.ts [EXISTS] Request validation & HTTP responses for /songs
│       │   └── roomController.ts [EXISTS] Request validation & HTTP responses for /rooms
│       ├── routes/              [EXISTS]
│       │   ├── songs.ts         [EXISTS] /api/v1/songs routes
│       │   └── rooms.ts         [EXISTS] /api/v1/rooms routes
│       ├── sockets/             [EXISTS]
│       │   └── roomHandlers.ts  [EXISTS] Socket.io room, FIFO reservation, host_action, vote_skip & FX handlers
│       └── scripts/             [EXISTS]
│           └── testSocketFlow.ts [EXISTS] Multi-client Socket.io + Redis FIFO verification script
│
├── frontend/                    [EXISTS] Vite + React + TypeScript + Tailwind CSS
│   ├── Dockerfile               [PLANNED — Phase 4]
│   ├── package.json             [EXISTS] Frontend dependencies & scripts (dev, build, preview)
│   ├── tsconfig.json            [EXISTS] TypeScript compiler settings
│   ├── vite.config.ts           [EXISTS] Vite dev server (host: true) + /api & /socket.io proxy to :4000
│   ├── index.html               [EXISTS] Root HTML entry
│   └── src/
│       ├── main.tsx             [EXISTS] React DOM mount
│       ├── index.css            [EXISTS] Tailwind CSS v4 import & dark theme base
│       ├── App.tsx              [EXISTS] React Router (/, /host -> HostView, /join/:code -> GuestRemote)
│       ├── api/                 [EXISTS]
│       │   ├── roomApi.ts       [EXISTS] REST helpers (POST /rooms/create, GET /rooms/:code/verify)
│       │   ├── songApi.ts       [EXISTS] REST helper (GET /songs?search=...)
│       │   └── socketClient.ts  [EXISTS] Socket.io client emitters & listeners (/socket.io -> :4000)
│       ├── data/                [EXISTS]
│       │   └── mockData.ts      [EXISTS] Shared song/queue TypeScript types & fallback sample songs
│       └── pages/
│           ├── HomePage.tsx     [EXISTS] Landing page (Open Host TV / Join Room by code)
│           ├── HostView.tsx     [EXISTS] TV/Laptop display (YouTube + QR + Now Singing + FIFO ticker)
│           └── GuestRemote.tsx  [EXISTS] Mobile browser remote (Search + Reserve + Queue + Skip + FX)
│
├── nginx/                       [PLANNED — Phase 4] Reverse proxy config for AWS EC2
└── .github/workflows/           [PLANNED — Phase 4] GitHub Actions CI/CD deployment pipeline
```
