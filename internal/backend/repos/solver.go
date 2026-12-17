package repos

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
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

type SolverFilter struct {
	Query  string
	Family string
	Limit  int
	Offset int
}

func (r *SolverRepo) List(ctx context.Context, filter SolverFilter) ([]SolverRecord, int, error) {
	limit, offset := NormalizePagination(filter.Limit, filter.Offset)

	var conditions []string
	var args []any
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		conditions = append(conditions, fmt.Sprintf(`(
			name ILIKE $%d OR
			COALESCE(description, '') ILIKE $%d OR
			family ILIKE $%d OR
			subtype ILIKE $%d OR
			version ILIKE $%d OR
			id::text ILIKE $%d
		)`, argIdx, argIdx, argIdx, argIdx, argIdx, argIdx))
		args = append(args, "%"+q+"%")
		argIdx++
	}
	if fam := strings.TrimSpace(filter.Family); fam != "" {
		conditions = append(conditions, fmt.Sprintf("family = $%d", argIdx))
		args = append(args, fam)
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM solvers %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT id, created_at, name, description, family, subtype, version, params
		FROM solvers
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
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
			return nil, 0, err
		}

		if descNull.Valid {
			rec.Description = &descNull.String
		}
		rec.Params = json.RawMessage(paramsBytes)

		records = append(records, rec)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return records, total, nil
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
