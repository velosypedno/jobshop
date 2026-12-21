package solution

import (
	"context"
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type Repo struct {
	db *sql.DB
}

func New(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Create(
	ctx context.Context,
	runID uuid.UUID,
	objectives domain.SolutionObjectives,
	sol core.Solution,
) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	objBytes, err := marshalObjectives(objectives)
	if err != nil {
		return uuid.Nil, err
	}
	scheduleBytes, err := sol.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}

	query := `
		INSERT INTO solutions (id, run_id, created_at, objectives, schedule)
		VALUES ($1, $2, $3, $4, $5)
	`
	if _, err := r.db.ExecContext(ctx, query, id, runID, createdAt, objBytes, scheduleBytes); err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Solution, error) {
	query := `
		SELECT id, run_id, created_at, objectives, schedule
		FROM solutions
		WHERE id = $1
	`
	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.Solution{}, err
	}
	return row.toDomain()
}

func (r *Repo) ListByRunID(ctx context.Context, runID uuid.UUID) ([]domain.Solution, error) {
	query := `
		SELECT id, run_id, created_at, objectives, schedule
		FROM solutions
		WHERE run_id = $1
		ORDER BY created_at ASC
	`
	rows, err := r.db.QueryContext(ctx, query, runID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []domain.Solution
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
