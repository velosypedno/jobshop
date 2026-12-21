package batch

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(ctx context.Context, name string, description *string, runsPerPair int) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()
	if runsPerPair < 1 {
		runsPerPair = 1
	}

	var descVal any
	if description != nil {
		descVal = *description
	}

	query := `
		INSERT INTO batches (id, created_at, name, description, runs_per_pair)
		VALUES ($1, $2, $3, $4, $5)
	`
	if _, err := r.db.ExecContext(ctx, query, id, createdAt, name, descVal, runsPerPair); err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.BatchSummary, error) {
	query := `
		SELECT
			b.id,
			b.created_at,
			b.name,
			b.description,
			b.runs_per_pair,
			COUNT(r.id) AS total_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'pending') AS pending_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'running') AS running_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'completed') AS completed_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'failed') AS failed_runs
		FROM batches b
		LEFT JOIN runs r ON r.batch_id = b.id
		WHERE b.id = $1
		GROUP BY b.id
	`

	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.BatchSummary{}, err
	}
	return row.toDomain(), nil
}

func (r *Repo) List(ctx context.Context, filter domain.BatchFilter) ([]domain.BatchSummary, int, error) {
	limit, offset := domain.NormalizePagination(filter.Limit, filter.Offset)

	var args []any
	whereClause := ""
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		whereClause = fmt.Sprintf(`
			WHERE b.name ILIKE $%d
			   OR COALESCE(b.description, '') ILIKE $%d
			   OR b.id::text ILIKE $%d
		`, argIdx, argIdx, argIdx)
		args = append(args, "%"+q+"%")
		argIdx++
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM batches b %s", whereClause)
	if err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := fmt.Sprintf(`
		SELECT
			b.id,
			b.created_at,
			b.name,
			b.description,
			b.runs_per_pair,
			COUNT(r.id) AS total_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'pending') AS pending_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'running') AS running_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'completed') AS completed_runs,
			COUNT(r.id) FILTER (WHERE r.status = 'failed') AS failed_runs
		FROM batches b
		LEFT JOIN runs r ON r.batch_id = b.id
		%s
		GROUP BY b.id
		ORDER BY b.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var summaries []domain.BatchSummary
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		summaries = append(summaries, row.toDomain())
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return summaries, total, nil
}

func (r *Repo) UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error {
	query := `UPDATE batches SET name = $1, description = $2 WHERE id = $3`
	var descVal any
	if description != nil {
		descVal = *description
	}
	res, err := r.db.ExecContext(ctx, query, name, descVal, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (r *Repo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM batches WHERE id = $1`, id)
	return err
}
