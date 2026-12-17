CREATE TABLE solvers (
    id          UUID PRIMARY KEY,
    created_at  TIMESTAMP NOT NULL,
    name        VARCHAR(255) NOT NULL,
    description TEXT,
    family      VARCHAR(64) NOT NULL,
    subtype     VARCHAR(64) NOT NULL,
    version     VARCHAR(32) NOT NULL,
    params      JSONB NOT NULL
);

CREATE INDEX idx_solvers_builder_key ON solvers (family, subtype, version);
