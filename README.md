# JobShop

DAG-based Job Shop Scheduling backend (Go + PostgreSQL) and web UI (React + Vite).

## Prerequisites

- **Go** `1.26+` (for running the backend locally)
- **Task (Taskfile)** `v3` (`taskfile.yml` uses `version: '3'`, tested with `v3.54`)
- **Docker** & **Docker Compose** (PostgreSQL `17.5` & optional containerized services)
- **Node.js** & **npm** (for the frontend)

## Environment Setup

Copy the example environment files and update the values (e.g. `DB_PASSWORD`):

```bash
task copy:env # copies .env.example -> .env
cp frontend/.env.example frontend/.env
```

`.env` is shared by both local development (`DB_HOST=localhost`) and Docker Compose (`docker-compose.yml` automatically overrides `DB_HOST=postgres` for containers). Review and edit `.env` and `frontend/.env` before starting the services.

## Task Runner

List all available tasks:

```bash
task
```

## Quick Start (Local Development)

### 1. Start PostgreSQL (Docker)

```bash
task docker:postgres:up
```

Stop PostgreSQL:

```bash
task docker:postgres:down
```

### 2. Run Database Migrations

**Option A — via Docker migrator:**

```bash
task docker:migrator:up
```

**Option B — locally (requires `migrate` CLI):**

```bash
task install:migrator
task db:migrate:up
```

Roll back migrations (optionally pass a step count):

```bash
task db:migrate:down -- 1
```

### 3. Run Backend Locally (Outside Docker)

Loads `.env` and starts the API server (default `http://localhost:8080`):

```bash
task backend:run
```

### 4. Run Frontend

```bash
cd frontend
npm install
npm run dev
```

## Run Full Backend Stack in Docker

Start or stop PostgreSQL, migrator, and backend together:

```bash
task docker:up
task docker:down
```
