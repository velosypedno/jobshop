DROP INDEX IF EXISTS idx_factory_configurations_parent_id;
DROP INDEX IF EXISTS idx_factory_configurations_is_valid;

ALTER TABLE factory_configurations
    DROP COLUMN IF EXISTS validation_error,
    DROP COLUMN IF EXISTS is_valid,
    DROP COLUMN IF EXISTS parent_id;
