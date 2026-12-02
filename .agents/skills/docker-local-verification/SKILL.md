---
name: docker-local-verification
description: >-
  Guides starting, inspecting, and troubleshooting KantaHub's Docker Compose
  containers (PostgreSQL 16, Redis 7, and later api/web). Use when running
  containers, debugging startup/connection errors, or checking container health.
---

# Docker Local Verification Playbook

Follow these steps whenever working with [`docker-compose.yml`](../../docker-compose.yml) or troubleshooting database/Redis connectivity.

## Safe Commands

1. **Start data services in background:**
   `docker compose up -d`
2. **Verify healthcheck status (must show `healthy`):**
   `docker compose ps`
3. **Inspect logs on failure (reproduce/observe before editing):**
   `docker compose logs --tail=50 db`
   `docker compose logs --tail=50 redis`
4. **Test direct container connectivity:**
   - Redis ping: `docker exec kantahub-redis redis-cli ping`
   - Postgres readiness: `docker exec kantahub-postgres pg_isready -U kantahub_user -d kantahub`

## Rules

- **Never run `docker compose down -v`** without explicit user permission (`-v` deletes persistent database and Redis volumes).
- Always explain what each flag/command does when guiding the user through local cloud/Docker setup.
