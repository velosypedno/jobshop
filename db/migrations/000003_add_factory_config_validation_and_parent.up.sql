ALTER TABLE factory_configurations
    ADD COLUMN parent_id        UUID REFERENCES factory_configurations(id) ON DELETE SET NULL,
    ADD COLUMN is_valid         BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN validation_error JSONB;

CREATE INDEX idx_factory_configurations_is_valid
    ON factory_configurations (is_valid);

CREATE INDEX idx_factory_configurations_parent_id
    ON factory_configurations (parent_id);
