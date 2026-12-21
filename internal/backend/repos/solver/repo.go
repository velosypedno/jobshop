package solver

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/repos"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func normalizeParamsJSON(raw json.RawMessage) []byte {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return []byte("{}")
	}
	return trimmed
}

func (r *Repo) Create(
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

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error) {
	query := `
		SELECT id, created_at, name, description, family, subtype, version, params
		FROM solvers
		WHERE id = $1
	`

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.Solver{}, err
	}
	return row.toDomain(), nil
}

func (r *Repo) List(ctx context.Context, filter domain.SolverFilter) ([]domain.Solver, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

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

	var records []domain.Solver
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		records = append(records, row.toDomain())
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

func (r *Repo) UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error {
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

func (r *Repo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM solvers WHERE id = $1`, id)
	if repos.IsForeignKeyViolation(err) {
		return domain.ErrResourceInUse
	}
	return err
}
