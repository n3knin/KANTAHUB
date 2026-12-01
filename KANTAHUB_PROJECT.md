# KantaHub: Distributed Smart Videoke & Real-Time Queue System

**Developer:** Nino Paulo Malvar  
**Role:** Backend-Focused Software Engineer  
**Focus Areas:** Real-Time WebSockets, In-Memory Queues, Distributed Systems, Containerization (Docker) & Cloud Deployment (AWS)  
**Status:** In Development  

---

## 1. Executive Summary & Vision

**KantaHub** is a distributed, multi-device smart karaoke queueing web application (PWA-ready website) designed to eliminate the friction of traditional videoke setups (physical songbooks, clunky remote controls, and unorganized song request disputes).

### The Experience:
1. **The Host Screen (TV / Laptop Browser):** Acts as the centralized media display. It plays YouTube karaoke videos (which already include on-screen lyrics), shows the room's permanent QR code, displays a live "Now Singing" banner, and streams an upcoming reserved song queue ticker along the bottom.
2. **The Mobile Remote (Smartphone Browser):** Any party guest scans the QR code on the TV to open an instant web remote in their mobile browser—**no app download required**. Guests can search the song catalog, **reserve songs** into a fair first-come, first-served (FIFO) queue under their name, cancel their own queued reservation, vote to skip, and trigger real-time soundboard audio effects (applause, cheers, airhorn) that play on the main sound system.

---

## 2. System Architecture & Data Flow

```mermaid
flowchart TD
    subgraph Clients["Clients Layer (Web Browsers)"]
        Host["Host Display (TV / Laptop)<br/>• YouTube Karaoke Player<br/>• Room QR Code & Live Ticker<br/>• Soundboard Audio Output"]
        Guest1["Guest Mobile Remote 1<br/>• Search & Reserve Songs (FIFO)<br/>• Cancel Own Reservation"]
        Guest2["Guest Mobile Remote 2<br/>• Soundboard FX<br/>• Vote Skip & Live Songbook"]
    end

    subgraph Gateway["Reverse Proxy & Gateway"]
        Nginx["Nginx Reverse Proxy<br/>• SSL Termination (Certbot)<br/>• WebSocket Upgrade (HTTP to WS)"]
    end

    subgraph Backend["Application & Real-Time Layer (Docker)"]
        API["KantaHub Core Server<br/>• Node.js + TypeScript (Express)<br/>• Socket.io WebSocket Server<br/>• Room Manager & Host Auth"]
    end

    subgraph Data["Persistence & State Layer (Docker)"]
        Redis[("Redis 7 (In-Memory)<br/>• FIFO Song Queue (List)<br/>• Live Room State & Skip Votes<br/>• Auto-Expiring Room TTL")]
        Postgres[("PostgreSQL 16 Database<br/>• Song Catalog (pg_trgm indexed)<br/>• Rooms & Session History")]
    end

    Host <-->|WebSockets| Nginx
    Guest1 <-->|WebSockets / REST| Nginx
    Guest2 <-->|WebSockets / REST| Nginx

    Nginx <--> API
    API <-->|Atomic Queue Ops| Redis
    API <-->|Catalog & History Queries| Postgres
```

---

## 3. Technology Stack & DevOps Topology

| Layer | Technology | Engineering Value / Why Chosen |
| :--- | :--- | :--- |
| **Backend API & WebSockets** | **Node.js + TypeScript (Express + Socket.io)** | Low-latency duplex communication, shared TypeScript types with React, built-in room channels, and reconnection resilience. |
| **In-Memory Queue & State** | **Redis (v7.x)** | Atomic FIFO list operations (`RPUSH`/`LPOP`) for the real-time singer reservation queue, skip-vote sets, and sub-millisecond state reads with room TTLs. |
| **Persistent Storage** | **PostgreSQL (v16.x)** | Relational storage with `pg_trgm` GIN trigram indexing for fast partial/fuzzy search across song titles and artists. |
| **Frontend Clients** | **Vite + React + TypeScript + Tailwind CSS** | Single web app with two views: mobile-first remote + cinema/dark-mode TV display. |
| **Containerization** | **Docker & Docker Compose** | Multi-service orchestration (`api`, `web`, `db`, `redis`) with healthchecks and network isolation. |
| **Reverse Proxy & Routing** | **Nginx** | Port routing, SSL/HTTPS handling, and WebSocket header forwarding (`Upgrade` and `Connection`). |
| **Cloud Infrastructure** | **AWS EC2 (Ubuntu Linux)** | Hands-on Linux server administration, VPC Security Groups, IAM, Elastic IP, and production Docker hosting. |
| **CI/CD Pipeline** | **GitHub Actions** | Automated build checks and SSH/Docker redeploy to EC2 on `git push`. |

---

## 4. Relational Database Schema (PostgreSQL)

```sql
-- Enable trigram extension for fast substring search (ILIKE '%query%')
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Songs Catalog Table
CREATE TABLE songs (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    genre VARCHAR(50),
    language VARCHAR(50) DEFAULT 'English', -- English, Tagalog, Bisaya, etc.
    duration_seconds INT NOT NULL,
    youtube_video_id VARCHAR(50) NOT NULL,  -- Embeddable YouTube karaoke video ID
    lyrics_lrc TEXT,                        -- Optional LRC lyrics (YouTube videos already include burned-in lyrics)
    play_count INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_songs_title_trgm ON songs USING GIN (title gin_trgm_ops);
CREATE INDEX idx_songs_artist_trgm ON songs USING GIN (artist gin_trgm_ops);
CREATE INDEX idx_songs_language ON songs (language);

-- 2. Party Rooms Table
CREATE TABLE rooms (
    id SERIAL PRIMARY KEY,
    room_code VARCHAR(10) UNIQUE NOT NULL,  -- e.g. "KTV-88"
    host_name VARCHAR(100) DEFAULT 'Host',
    host_token VARCHAR(64) NOT NULL,        -- Authorizes host playback controls
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP WITH TIME ZONE
);

-- 3. Room Session History Table (Analytics & Recaps)
CREATE TABLE room_history (
    id SERIAL PRIMARY KEY,
    room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
    song_id INT REFERENCES songs(id),
    singer_name VARCHAR(100) NOT NULL,
    sung_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

---

## 5. In-Memory Real-Time State (Redis Structure)

To ensure high performance and avoid database writes on every queue change during a party, live session state is stored in Redis with an automatic expiration (e.g., 24h TTL):

* **Room State Hash:** `room:<room_code>:state`
  ```json
  {
    "current_song": {
      "queue_id": "uuid-0",
      "song_id": 42,
      "title": "Ang Huling El Bimbo",
      "artist": "Eraserheads",
      "singer": "Nino",
      "guest_id": "guest-uuid-1",
      "youtube_video_id": "VIDEO_ID",
      "started_at": 1733000000
    },
    "is_playing": true,
    "active_users": 6
  }
  ```
* **FIFO Reserved Song Queue (Redis List):** `room:<room_code>:queue`
  Strict first-come, first-served reservation order (`RPUSH` on reserve, `LPOP` when advancing to the next song):
  ```json
  [
    {
      "queue_id": "uuid-1",
      "song_id": 105,
      "title": "Beer",
      "artist": "Itchyworms",
      "singer": "Mark",
      "guest_id": "guest-uuid-2",
      "reserved_at": 1733000050
    }
  ]
  ```
* **Skip Votes Set:** `room:<room_code>:skip_votes`
  A Redis `SET` of persistent `guest_id` values (stored in the phone's `localStorage`) so mobile disconnects/reconnects cannot duplicate skip votes.

---

## 6. Real-Time WebSockets Event Contract

### Client $\to$ Server Events:
| Event Name | Payload | Description |
| :--- | :--- | :--- |
| `join_room` | `{ room_code, user_name, guest_id, role: "guest" \| "host", host_token? }` | Registers socket connection to the room channel and verifies `host_token` if `role === "host"`. |
| `reserve_song` | `{ room_code, song_id, singer, guest_id }` | Appends a reserved song to the FIFO queue in Redis (starts playback immediately if TV is idle). |
| `cancel_reservation` | `{ room_code, queue_id, guest_id }` | Allows a guest to remove their own queued reservation (or host to remove any). |
| `vote_skip` | `{ room_code, guest_id }` | Registers a unique vote to skip the current track. |
| `trigger_fx` | `{ room_code, effect: "applause" \| "cheer" \| "airhorn" }` | Triggers sound effect on the Host TV speakers. |
| `host_action` | `{ room_code, host_token, action: "play" \| "pause" \| "next" }` | Host-only playback controls (also called when the current video finishes). |

### Server $\to$ Broadcast Events:
| Event Name | Target | Payload | Description |
| :--- | :--- | :--- | :--- |
| `room_sync` | Joining Socket | `{ current_song, is_playing, queue, active_users, skip_count }` | Hydrates initial state when a phone or TV joins/reconnects. |
| `queue_updated` | Entire Room | `{ queue: [...] }` | Broadcasts the updated FIFO queue whenever a song is reserved, cancelled, or popped. |
| `now_playing` | Entire Room | `{ current_song: {...} \| null, is_playing }` | Emitted when a new song starts or the queue empties. |
| `play_sound_fx` | Host Screen Only | `{ effect: "applause" }` | Instructs Host TV to play the audio sound effect. |
| `room_stats` | Entire Room | `{ active_users, skip_count }` | Updates active participant count and skip votes. |

---

## 7. REST API Endpoints

### Health & Catalog:
* `GET /api/v1/health` $\to$ Returns server status, uptime, and live PostgreSQL + Redis connectivity checks.
* `GET /api/v1/songs?search=eraserheads&limit=20` $\to$ Returns matching songs from PostgreSQL using trigram search.
* `GET /api/v1/songs/:id` $\to$ Retrieves single song details.
* `POST /api/v1/songs` $\to$ Admin/seed endpoint to add new tracks.

### Room Management:
* `POST /api/v1/rooms/create` $\to$ Generates a short room code, creates the room in Postgres + Redis, and returns `{ room_code, host_token }`.
* `GET /api/v1/rooms/:code/verify` $\to$ Verifies if a room is active before a guest joins from the mobile remote.

---

## 8. Docker & DevOps Blueprint

### 1. Multi-Container `docker-compose.yml` Architecture:
```yaml
services:
  api:
    build: ./backend
    container_name: kantahub-api
    restart: unless-stopped
    environment:
      - PORT=5000
      - DATABASE_URL=postgresql://kantahub_user:secretpassword@db:5432/kantahub
      - REDIS_URL=redis://redis:6379
      - CORS_ORIGIN=*
    ports:
      - "5000:5000"
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy

  web:
    build: ./frontend
    container_name: kantahub-web
    restart: unless-stopped
    ports:
      - "3000:80"
    depends_on:
      - api

  db:
    image: postgres:16-alpine
    container_name: kantahub-postgres
    restart: unless-stopped
    environment:
      - POSTGRES_USER=kantahub_user
      - POSTGRES_PASSWORD=secretpassword
      - POSTGRES_DB=kantahub
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U kantahub_user -d kantahub"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: kantahub-redis
    restart: unless-stopped
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

### 2. Critical Nginx WebSocket Configuration for AWS EC2:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Frontend Static App
    location / {
        proxy_pass http://localhost:3000;
    }

    # Backend API & WebSockets
    location /socket.io/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

---

## 9. Phased Execution Roadmap

### Phase 1: Local Foundation, Docker Data Layer & Seed Data
1. Initialize the repository (`backend/`, `frontend/`, `docker-compose.yml`).
2. Start PostgreSQL 16 and Redis 7 locally using Docker Compose.
3. Run the PostgreSQL schema migration (`songs`, `rooms`, `room_history` + `pg_trgm`).
4. Seed a starter dataset of ~50 embeddable Pinoy & International YouTube karaoke tracks.
5. Implement `/api/v1/health`, `/api/v1/songs`, and `/api/v1/rooms` REST endpoints.

### Phase 2: WebSockets & FIFO Reservation Engine
1. Set up Socket.io server with room channels and `host_token` verification.
2. Wire up Redis for atomic FIFO song reservation (`reserve_song`, `cancel_reservation`, `next`, `vote_skip`).
3. Verify real-time sync across multiple simulated clients before building the UI.

### Phase 3: The Web Clients (Host TV Screen & Mobile Remote)
1. **Host Display:** Full-screen TV view with YouTube karaoke player, QR Code display, "Now Singing" banner, soundboard speaker audio, and bottom queue ticker.
2. **Mobile Remote:** Mobile-first song search, "Reserve Song" button, live queue position view, cancel own song, and soundboard buttons.
3. *(Optional enhancement)* Add dynamic YouTube search caching or LRCLIB lyrics overlay.

### Phase 4: Cloud & DevOps Deployment (Docker $\to$ AWS EC2)
1. Write production multi-stage `Dockerfile`s for `backend` and `frontend`.
2. Verify full multi-container communication locally via `docker compose up --build`.
3. Provision an Ubuntu EC2 instance on AWS, configure Security Groups (`22`, `80`, `443`), and add swap memory.
4. Configure Nginx reverse proxy with WebSocket upgrade headers and free SSL (Certbot).
5. Set up a GitHub Actions CI/CD workflow for automated deployment on `git push main`.
