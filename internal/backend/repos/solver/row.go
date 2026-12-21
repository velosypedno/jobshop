package solver

import (
	"database/sql"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type dbRow struct {
	id          uuid.UUID
	createdAt   time.Time
	name        string
	description sql.NullString
	family      string
	subtype     string
	version     string
	params      []byte
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.createdAt,
		&r.name,
		&r.description,
		&r.family,
		&r.subtype,
		&r.version,
		&r.params,
	)
	return r, err
}

func (r dbRow) toDomain() domain.Solver {
	rec := domain.Solver{
		ID:        r.id,
		CreatedAt: r.createdAt,
		Name:      r.name,
		Family:    r.family,
		Subtype:   r.subtype,
		Version:   r.version,
		Params:    json.RawMessage(r.params),
	}
	if r.description.Valid {
		desc := r.description.String
		rec.Description = &desc
	}
	return rec
}
