# LearnSpace

[![CI](https://github.com/skywalkersPadawan/learnspace/actions/workflows/ci.yml/badge.svg)](https://github.com/skywalkersPadawan/learnspace/actions/workflows/ci.yml)

Multi-tenant learning management system for training organizations: organizations, courses, enrollments, lesson player, quizzes, assignments, progress tracking, certificates, announcements, notifications, reports, audit logs, and settings.

**Status:** Product phases **0–6** are complete on `main`.

## Features (overview)

- **Roles:** `super_admin`, `org_admin`, `instructor`, `student` (demo org: Apex Training Institute)
- **Learning:** course builder, enrollments, lesson player, quizzes, assignments, completion rules
- **Certificates:** issued asynchronously via the worker (BullMQ); public verification endpoint
- **Operations:** announcements (including scheduled), notifications, report exports, audit trail

## Prerequisites

- **Node.js** 20+ and npm
- **Docker** (Docker Desktop or compatible engine) for Postgres, Redis, and optional MinIO

## Quick start

From the repository root:

1. **Environment**

   ```bash
   cp .env.example .env
   ```

   Use the defaults for local development. Change all JWT-related secrets before any shared or deployed environment.

2. **Dependencies**

   ```bash
   npm install
   ```

3. **Infrastructure**

   Postgres and Redis (required):

   ```bash
   docker compose up -d
   ```

   MinIO (uploads, certificates, and other object storage) uses the `storage` profile:

   ```bash
   docker compose --profile storage up -d
   ```

   | Service  | Host port | Notes                                     |
   | -------- | --------- | ----------------------------------------- |
   | Postgres | 5434      | Maps to 5432 in the container             |
   | Redis    | 6380      | BullMQ queues                             |
   | MinIO    | 9000      | API; console on 9001 when profile enabled |

4. **Database**

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   `db:migrate` may prompt for a migration name on first run. `npm run db:generate` runs as part of install/migrate; safe to repeat.

## Development

Run these in **separate terminals** for the full product (certificates, report exports, and scheduled announcements need the worker):

```bash
npm run dev:api
npm run dev:web
npm run dev:worker
```

> **Note:** `npm run dev` starts only the API and web workspaces—not the worker.

| Service       | URL                                 |
| ------------- | ----------------------------------- |
| Web (Next.js) | http://localhost:3001               |
| API base      | http://localhost:4000/api/v1        |
| Swagger       | http://localhost:4000/api/docs      |
| Health        | http://localhost:4000/api/v1/health |

Set in `.env`: `WEB_URL=http://localhost:3001`, `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`.

Email verification and password-reset links are logged to the **API console** in development.

## Demo accounts

Password for every seeded user: `Demo1234!` (development seed only).

| Role               | Email                  |
| ------------------ | ---------------------- |
| Super Admin        | super@learnspace.local |
| Organization Admin | admin@apex.local       |
| Instructor         | instructor@apex.local  |
| Student            | student@apex.local     |

## Smoke checks

With API, web, and worker running:

1. `docker compose ps` — Postgres and Redis healthy (and MinIO if using storage).
2. `curl http://localhost:4000/api/v1/health` — expect `status: ok`.
3. Sign in as `admin@apex.local` → admin area; as `student@apex.local` → student area.
4. As a student, admin-only API routes should return **403** (e.g. admin overview).

## End-to-end tests (Playwright)

Golden-path browser tests live under `e2e/`. They start the API and web dev servers, run `prisma migrate deploy` and `db:seed` (unless `PLAYWRIGHT_SKIP_DB_PREP=1`), then exercise sign-in and role smoke flows.

**Prerequisites:** Docker with Postgres and Redis (`docker compose up -d`), same JWT secrets as API tests below.

```bash
npx playwright install chromium
npm run test:e2e
```

CI runs these in a separate **e2e** job with service containers for Postgres and Redis.

## Scripts

| Command                     | Purpose                                        |
| --------------------------- | ---------------------------------------------- |
| `npm run dev:api`           | NestJS API (watch)                             |
| `npm run dev:web`           | Next.js dev server (port 3001)                 |
| `npm run dev:worker`        | BullMQ worker (certs, exports, scheduled jobs) |
| `npm run build`             | Build shared package and all workspaces        |
| `npm run lint`              | Lint all workspaces                            |
| `npm run test`              | API unit tests (Jest)                          |
| `npm run test:e2e`          | Playwright golden-path E2E (needs Docker)      |
| `npm run test:e2e:ui`       | Playwright UI mode                             |
| `npm run format:check`      | Prettier check                                 |
| `npm run format`            | Prettier write                                 |
| `npm run db:migrate`        | Prisma migrate (development)                   |
| `npm run db:migrate:deploy` | Prisma migrate (deploy)                        |
| `npm run db:seed`           | Seed roles, permissions, demo org and users    |
| `npm run db:generate`       | Generate Prisma client                         |
| `npm run db:studio`         | Prisma Studio                                  |

## Repository layout

| Path              | Role                                    |
| ----------------- | --------------------------------------- |
| `apps/web`        | Next.js 15 frontend                     |
| `apps/api`        | NestJS REST API (`/api/v1`)             |
| `apps/worker`     | Background jobs (BullMQ)                |
| `packages/shared` | Shared types, queue names, job payloads |
| `prisma/`         | Schema, migrations, seed                |

## Stack

Next.js (App Router), NestJS, PostgreSQL, Prisma, Redis, BullMQ, MinIO (S3-compatible), Docker Compose, Playwright (post-product E2E), GitHub Actions (format, lint, test, build, and E2E on PRs and pushes to `main`).

## Contributing

Before opening a PR, from the repo root:

```bash
npm run format:check
npm run lint
npm run test
npm run build
```

For local API tests, set at least:

```bash
export JWT_ACCESS_SECRET="ci-access-secret-minimum-32-characters-long"
export JWT_REFRESH_SECRET="ci-refresh-secret-minimum-32-characters-long"
export AUTH_TOKEN_SECRET="ci-auth-token-secret-minimum-32-characters"
export NEXT_PUBLIC_API_URL="http://localhost:4000/api/v1"
```

Use `DATABASE_URL` from `.env` (Postgres on host port **5434**). CI uses its own Postgres URL on the GitHub runner.

Run `format:check` on its own line—do not append shell comments on the same line as npm scripts.

## Planning documentation (not in git)

Detailed product and engineering specs live under `docs/` on a local clone only; that folder is **not** committed. Typical files: `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `PHASE_PLAN.md`, `WORKFLOW.md`, `PHASE_PR_PLAYBOOK.md`.

## License

[MIT](LICENSE)
