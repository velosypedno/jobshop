package problem

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(ctx context.Context, factoryConfigID uuid.UUID, name *string, order core.Order, prob core.Problem) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	orderJSON, err := codec.EncodeOrder(order)
	if err != nil {
		return uuid.Nil, err
	}
	problemJSON, err := codec.EncodeProblem(prob)
	if err != nil {
		return uuid.Nil, err
	}

	var nameVal any
	if name != nil {
		nameVal = *name
	}

	query := `
		INSERT INTO problems (id, factory_config_id, created_at, name, "order", problem)
		VALUES ($1, $2, $3, $4, $5, $6)
	`

	_, err = r.db.ExecContext(ctx, query, id, factoryConfigID, createdAt, nameVal, orderJSON, problemJSON)
	if err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error) {
	query := `
		SELECT id, factory_config_id, created_at, name, "order", problem
		FROM problems
		WHERE id = $1
	`

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.Problem{}, err
	}
	return row.toDomain()
}

func scanRows(rows *sql.Rows) ([]domain.Problem, error) {
	var records []domain.Problem
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, err
		}
		rec, err := row.toDomain()
		if err != nil {
			return nil, err
		}
		records = append(records, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return records, nil
}

func (r *Repo) List(ctx context.Context, filter domain.ProblemFilter) ([]domain.Problem, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

	var args []any
	whereClause := ""
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		whereClause = fmt.Sprintf(`
			WHERE COALESCE(p.name, '') ILIKE $%d
			   OR p.id::text ILIKE $%d
			   OR p.factory_config_id::text ILIKE $%d
			   OR COALESCE(fc.name, '') ILIKE $%d
		`, argIdx, argIdx, argIdx, argIdx)
		args = append(args, "%"+q+"%")
		argIdx++
	}

	var total int
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM problems p
		LEFT JOIN factory_configurations fc ON fc.id = p.factory_config_id
		%s
	`, whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT p.id, p.factory_config_id, p.created_at, p.name, p."order", p.problem
		FROM problems p
		LEFT JOIN factory_configurations fc ON fc.id = p.factory_config_id
		%s
		ORDER BY p.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	records, err := scanRows(rows)
	if err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

func (r *Repo) ListByFactoryConfigID(ctx context.Context, factoryConfigID uuid.UUID) ([]domain.Problem, error) {
	query := `
		SELECT id, factory_config_id, created_at, name, "order", problem
		FROM problems
		WHERE factory_config_id = $1
		ORDER BY created_at DESC
	`

	rows, err := r.db.QueryContext(ctx, query, factoryConfigID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	return scanRows(rows)
}

func (r *Repo) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
	query := `
		UPDATE problems
		SET name = $1
		WHERE id = $2
	`

	var nameVal any
	if name != nil {
		nameVal = *name
	}

	result, err := r.db.ExecContext(ctx, query, nameVal, id)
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
	_, err := r.db.ExecContext(ctx, `DELETE FROM problems WHERE id = $1`, id)
	if repos.IsForeignKeyViolation(err) {
		return domain.ErrResourceInUse
	}
	return err
}
