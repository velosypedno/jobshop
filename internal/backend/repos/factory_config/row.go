package factoryconfig

import (
	"database/sql"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type dbRow struct {
	id              uuid.UUID
	parentID        uuid.NullUUID
	createdAt       time.Time
	version         string
	name            sql.NullString
	isValid         bool
	validationError []byte
	config          []byte
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.parentID,
		&r.createdAt,
		&r.version,
		&r.name,
		&r.isValid,
		&r.validationError,
		&r.config,
	)
	return r, err
}

func (r dbRow) toDomain() (domain.FactoryConfig, error) {
	rec := domain.FactoryConfig{
		ID:        r.id,
		CreatedAt: r.createdAt,
		Version:   r.version,
		IsValid:   r.isValid,
	}

	if r.parentID.Valid {
		pid := r.parentID.UUID
		rec.ParentID = &pid
	}
	if r.name.Valid {
		name := r.name.String
		rec.Name = &name
	}
	if len(r.validationError) > 0 {
		var cfgErr core.FactoryConfigError
		if err := json.Unmarshal(r.validationError, &cfgErr); err != nil {
			return domain.FactoryConfig{}, err
		}
		rec.ValidationError = &cfgErr
	}

	cfg, err := core.FromJSON(r.config)
	if err != nil {
		return domain.FactoryConfig{}, err
	}
	rec.Config = cfg

	return rec, nil
}
