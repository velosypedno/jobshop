# Database Entities

PostgreSQL schema (`db/migrations/000001`–`000008`).

## ER Diagram

```mermaid
erDiagram
    factory_configurations {
        uuid id PK
        uuid parent_id FK "nullable, self-reference"
        timestamp created_at
        varchar_64 version
        varchar_255 name "nullable"
        boolean is_valid "default true"
        jsonb validation_error "nullable"
        jsonb config
    }

    problems {
        uuid id PK
        uuid factory_config_id FK
        timestamp created_at
        varchar_255 name "nullable"
        jsonb order
        jsonb problem
    }

    solvers {
        uuid id PK
        timestamp created_at
        varchar_255 name
        text description "nullable"
        varchar_64 family
        varchar_64 subtype
        varchar_32 version
        jsonb params
    }

    batches {
        uuid id PK
        timestamp created_at
        varchar_255 name
        text description "nullable"
    }

    run_sets {
        uuid id PK
        uuid batch_id FK "nullable"
        uuid problem_id FK
        uuid solver_id FK
        timestamp created_at
        varchar_255 name "nullable"
        text description "nullable"
        int planned_runs "default 1"
    }

    runs {
        uuid id PK
        uuid run_set_id FK
        int run_index
        varchar_32 status "pending | running | completed | failed"
        timestamp created_at
        timestamp started_at "nullable"
        timestamp finished_at "nullable"
        bigint runtime_ms "nullable"
        text error_message "nullable"
    }

    solutions {
        uuid id PK
        uuid run_id FK "UNIQUE (1:1)"
        timestamp created_at
        double_precision makespan_seconds
        double_precision utilization
        jsonb schedule
        jsonb telemetry "nullable"
    }

    factory_configurations |o--o{ factory_configurations : "parent_id (ON DELETE SET NULL)"
    factory_configurations ||--o{ problems : "factory_config_id (ON DELETE RESTRICT)"
    batches |o--o{ run_sets : "batch_id (ON DELETE CASCADE)"
    problems ||--o{ run_sets : "problem_id (ON DELETE RESTRICT)"
    solvers ||--o{ run_sets : "solver_id (ON DELETE RESTRICT)"
    run_sets ||--o{ runs : "run_set_id (ON DELETE CASCADE)"
    runs ||--o| solutions : "run_id UNIQUE (ON DELETE CASCADE)"
```

## Entities

- **`factory_configurations`** — Factory layout (machines and DAG job templates). Read-only except `name`; invalid drafts are stored with `is_valid = false` and `validation_error`. Derived versions link via `parent_id`.
- **`problems`** — Scheduling instance generated from a valid `factory_configuration` and an `order`. Read-only except `name`.
- **`solvers`** — Validated solver preset referencing a registry builder by `(family, subtype, version)` with immutable `params`. Only `name` and `description` are mutable.
- **`batches`** — Minimal named container grouping multiple `run_sets` (e.g., an `N problems × M solvers` experiment). Status and counts are computed dynamically from child `run_sets` and `runs`. Only `name` and `description` are mutable.
- **`run_sets`** — Repeated experiment of a single `(problem, solver)` pair (`planned_runs` repetitions, standalone or inside a `batch`). Aggregates run status counts and statistical metrics (`min/median/mean/max` makespan, mean utilization, best run). Only `name` and `description` are mutable.
- **`runs`** — Single asynchronous execution (`run_index` within a `run_set`). Tracks lifecycle `status` (`pending` → `running` → `completed` / `failed`), timestamps, `runtime_ms`, and `error_message`.
- **`solutions`** — Single-objective result of a completed `run` (strict `1:1` via `UNIQUE(run_id)`), storing typed `makespan_seconds`, `utilization`, the `schedule` JSONB, and optional solver-specific `telemetry` JSONB.
