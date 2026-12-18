package repos

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type ProblemRecord struct {
	ID              uuid.UUID
	FactoryConfigID uuid.UUID
	CreatedAt       time.Time
	Name            *string
	Order           core.Order
	Problem         core.Problem
}

type ProblemRepo struct {
	db *sql.DB
}

func NewProblemRepo(db *sql.DB) *ProblemRepo {
	return &ProblemRepo{
		db: db,
	}
}

func (r *ProblemRepo) Create(ctx context.Context, factoryConfigID uuid.UUID, name *string, order core.Order, problem core.Problem) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	orderJSON, err := order.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}

	problemJSON, err := problem.ToJSON()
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

func (r *ProblemRepo) GetByID(ctx context.Context, id uuid.UUID) (ProblemRecord, error) {
	query := `
		SELECT id, factory_config_id, created_at, name, "order", problem
		FROM problems
		WHERE id = $1
	`

	var rec ProblemRecord
	var nameNull sql.NullString
	var orderJSON, problemJSON []byte

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&rec.ID,
		&rec.FactoryConfigID,
		&rec.CreatedAt,
		&nameNull,
		&orderJSON,
		&problemJSON,
	)
	if err != nil {
		return ProblemRecord{}, err
	}

	if nameNull.Valid {
		rec.Name = &nameNull.String
	}

	order, err := core.OrderFromJSON(orderJSON)
	if err != nil {
		return ProblemRecord{}, err
	}
	rec.Order = order

	prob, err := core.ProblemFromJSON(problemJSON)
	if err != nil {
		return ProblemRecord{}, err
	}
	rec.Problem = prob

	return rec, nil
}

func scanProblemRows(rows *sql.Rows) ([]ProblemRecord, error) {
	var records []ProblemRecord
	for rows.Next() {
		var rec ProblemRecord
		var nameNull sql.NullString
		var orderJSON, problemJSON []byte

		if err := rows.Scan(&rec.ID, &rec.FactoryConfigID, &rec.CreatedAt, &nameNull, &orderJSON, &problemJSON); err != nil {
			return nil, err
		}

		if nameNull.Valid {
			rec.Name = &nameNull.String
		}

		order, err := core.OrderFromJSON(orderJSON)
		if err != nil {
			return nil, err
		}
		rec.Order = order

		prob, err := core.ProblemFromJSON(problemJSON)
		if err != nil {
			return nil, err
		}
		rec.Problem = prob

		records = append(records, rec)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return records, nil
}

type ProblemFilter struct {
	Query  string
	Limit  int
	Offset int
}

func (r *ProblemRepo) List(ctx context.Context, filter ProblemFilter) ([]ProblemRecord, int, error) {
	limit, offset := NormalizePagination(filter.Limit, filter.Offset)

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

	records, err := scanProblemRows(rows)
	if err != nil {
		return nil, 0, err
	}
	return records, total, nil
}

func (r *ProblemRepo) ListByFactoryConfigID(ctx context.Context, factoryConfigID uuid.UUID) ([]ProblemRecord, error) {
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

	return scanProblemRows(rows)
}

func (r *ProblemRepo) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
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

func (r *ProblemRepo) Delete(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM problems WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	if isForeignKeyViolation(err) {
		return ErrResourceInUse
	}
	return err
}
