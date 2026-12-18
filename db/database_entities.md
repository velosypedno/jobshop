# Database Entities

PostgreSQL schema (`db/migrations/000001`–`000006`).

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
        int runs_per_pair "default 1"
    }

    runs {
        uuid id PK
        uuid batch_id FK "nullable"
        uuid problem_id FK
        uuid solver_id FK
        varchar_32 status "pending | running | completed | failed"
        timestamp created_at
        timestamp started_at "nullable"
        timestamp finished_at "nullable"
        bigint runtime_ms "nullable"
        text error_message "nullable"
    }

    solutions {
        uuid id PK
        uuid run_id FK
        timestamp created_at
        jsonb objectives
        jsonb schedule
    }

    factory_configurations |o--o{ factory_configurations : "parent_id (ON DELETE SET NULL)"
    factory_configurations ||--o{ problems : "factory_config_id (ON DELETE RESTRICT)"
    batches |o--o{ runs : "batch_id (ON DELETE CASCADE)"
    problems ||--o{ runs : "problem_id (ON DELETE RESTRICT)"
    solvers ||--o{ runs : "solver_id (ON DELETE RESTRICT)"
    runs ||--o{ solutions : "run_id (ON DELETE CASCADE)"
```
