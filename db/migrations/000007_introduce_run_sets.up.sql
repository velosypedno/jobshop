DROP TABLE IF EXISTS solutions;
DROP TABLE IF EXISTS runs;
DROP TABLE IF EXISTS batches;

CREATE TABLE batches (
    id          UUID PRIMARY KEY,
    created_at  TIMESTAMP NOT NULL,
    name        VARCHAR(255) NOT NULL,
    description TEXT
);

CREATE TABLE run_sets (
    id           UUID PRIMARY KEY,
    batch_id     UUID REFERENCES batches(id) ON DELETE CASCADE,
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE RESTRICT,
    solver_id    UUID NOT NULL REFERENCES solvers(id) ON DELETE RESTRICT,
    created_at   TIMESTAMP NOT NULL,
    name         VARCHAR(255),
    description  TEXT,
    planned_runs INT NOT NULL DEFAULT 1
);

CREATE INDEX idx_run_sets_batch_id   ON run_sets (batch_id);
CREATE INDEX idx_run_sets_problem_id ON run_sets (problem_id);
CREATE INDEX idx_run_sets_solver_id  ON run_sets (solver_id);

CREATE TABLE runs (
    id            UUID PRIMARY KEY,
    run_set_id    UUID NOT NULL REFERENCES run_sets(id) ON DELETE CASCADE,
    run_index     INT NOT NULL,
    status        VARCHAR(32) NOT NULL,
    created_at    TIMESTAMP NOT NULL,
    started_at    TIMESTAMP,
    finished_at   TIMESTAMP,
    runtime_ms    BIGINT,
    error_message TEXT
);

CREATE INDEX idx_runs_run_set_id ON runs (run_set_id, run_index);
CREATE INDEX idx_runs_status     ON runs (status);

CREATE TABLE solutions (
    id               UUID PRIMARY KEY,
    run_id           UUID NOT NULL UNIQUE REFERENCES runs(id) ON DELETE CASCADE,
    created_at       TIMESTAMP NOT NULL,
    makespan_seconds DOUBLE PRECISION NOT NULL,
    utilization      DOUBLE PRECISION NOT NULL,
    schedule         JSONB NOT NULL
);
