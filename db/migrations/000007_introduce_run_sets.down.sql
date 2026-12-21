DROP TABLE IF EXISTS solutions;
DROP TABLE IF EXISTS runs;
DROP TABLE IF EXISTS run_sets;
DROP TABLE IF EXISTS batches;

CREATE TABLE batches (
    id            UUID PRIMARY KEY,
    created_at    TIMESTAMP NOT NULL,
    name          VARCHAR(255) NOT NULL,
    description   TEXT,
    runs_per_pair INT NOT NULL DEFAULT 1
);

CREATE TABLE runs (
    id            UUID PRIMARY KEY,
    batch_id      UUID REFERENCES batches(id) ON DELETE CASCADE,
    problem_id    UUID NOT NULL REFERENCES problems(id) ON DELETE RESTRICT,
    solver_id     UUID NOT NULL REFERENCES solvers(id) ON DELETE RESTRICT,
    status        VARCHAR(32) NOT NULL,
    created_at    TIMESTAMP NOT NULL,
    started_at    TIMESTAMP,
    finished_at   TIMESTAMP,
    runtime_ms    BIGINT,
    error_message TEXT
);

CREATE INDEX idx_runs_batch_id   ON runs (batch_id);
CREATE INDEX idx_runs_problem_id ON runs (problem_id);
CREATE INDEX idx_runs_solver_id  ON runs (solver_id);
CREATE INDEX idx_runs_status     ON runs (status);

CREATE TABLE solutions (
    id         UUID PRIMARY KEY,
    run_id     UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL,
    objectives JSONB NOT NULL,
    schedule   JSONB NOT NULL
);

CREATE INDEX idx_solutions_run_id ON solutions (run_id);
