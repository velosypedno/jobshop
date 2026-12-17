package repos

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type SolverRecord struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	Family      string
	Subtype     string
	Version     string
	Params      json.RawMessage
}

type SolverRepo struct {
	db *sql.DB
}

func NewSolverRepo(db *sql.DB) *SolverRepo {
	return &SolverRepo{db: db}
}

func normalizeParamsJSON(raw json.RawMessage) []byte {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return []byte("{}")
	}
	return trimmed
}

func (r *SolverRepo) Create(
	ctx context.Context,
	name string,
	description *string,
	family string,
	subtype string,
	version string,
	params json.RawMessage,
) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	var descVal any
	if description != nil {
		descVal = *description
	}

	query := `
		INSERT INTO solvers (id, created_at, name, description, family, subtype, version, params)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`

	_, err := r.db.ExecContext(ctx, query, id, createdAt, name, descVal, family, subtype, version, normalizeParamsJSON(params))
	if err != nil {
		return uuid.Nil, err
	}

	return id, nil
}

func (r *SolverRepo) GetByID(ctx context.Context, id uuid.UUID) (SolverRecord, error) {
	query := `
		SELECT id, created_at, name, description, family, subtype, version, params
		FROM solvers
		WHERE id = $1
	`

	var rec SolverRecord
	var descNull sql.NullString
	var paramsBytes []byte

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&rec.ID,
		&rec.CreatedAt,
		&rec.Name,
		&descNull,
		&rec.Family,
		&rec.Subtype,
		&rec.Version,
		&paramsBytes,
	)
	if err != nil {
		return SolverRecord{}, err
	}

	if descNull.Valid {
		rec.Description = &descNull.String
	}
	rec.Params = json.RawMessage(paramsBytes)

	return rec, nil
}

func (r *SolverRepo) List(ctx context.Context) ([]SolverRecord, error) {
	query := `
		SELECT id, created_at, name, description, family, subtype, version, params
		FROM solvers
		ORDER BY created_at DESC
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []SolverRecord
	for rows.Next() {
		var rec SolverRecord
		var descNull sql.NullString
		var paramsBytes []byte

		if err := rows.Scan(
			&rec.ID,
			&rec.CreatedAt,
			&rec.Name,
			&descNull,
			&rec.Family,
			&rec.Subtype,
			&rec.Version,
			&paramsBytes,
		); err != nil {
			return nil, err
		}

		if descNull.Valid {
			rec.Description = &descNull.String
		}
		rec.Params = json.RawMessage(paramsBytes)

		records = append(records, rec)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return records, nil
}

// UpdateMetadata updates only the mutable user fields (name and description).
// Structural fields (family, subtype, version, params) are immutable.
func (r *SolverRepo) UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error {
	query := `
		UPDATE solvers
		SET name = $1, description = $2
		WHERE id = $3
	`

	var descVal any
	if description != nil {
		descVal = *description
	}

	result, err := r.db.ExecContext(ctx, query, name, descVal, id)
	if err != nil {
		return err
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return sql.ErrNoRows
	}

	return nil
}

func (r *SolverRepo) Delete(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM solvers WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}
