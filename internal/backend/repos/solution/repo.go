package solution

import (
	"context"
	"database/sql"
	"encoding/json"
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
	telemetry json.RawMessage,
) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	scheduleBytes, err := sol.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}

	var telemetryArg any
	if len(telemetry) > 0 {
		telemetryArg = []byte(telemetry)
	}

	query := `
		INSERT INTO solutions (id, run_id, created_at, makespan_seconds, utilization, schedule, telemetry)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`
	if _, err := r.db.ExecContext(ctx, query, id, runID, createdAt, objectives.MakespanSeconds, objectives.Utilization, scheduleBytes, telemetryArg); err != nil {
		return uuid.Nil, err
	}
	return id, nil
}

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Solution, error) {
	query := `
		SELECT id, run_id, created_at, makespan_seconds, utilization, schedule, telemetry
		FROM solutions
		WHERE id = $1
	`
	row, err := scanRow(r.db.QueryRowContext(ctx, query, id))
	if err != nil {
		return domain.Solution{}, err
	}
	return row.toDomain(), nil
}

func (r *Repo) GetByRunID(ctx context.Context, runID uuid.UUID) (domain.Solution, error) {
	query := `
		SELECT id, run_id, created_at, makespan_seconds, utilization, schedule, telemetry
		FROM solutions
		WHERE run_id = $1
	`
	row, err := scanRow(r.db.QueryRowContext(ctx, query, runID))
	if err != nil {
		return domain.Solution{}, err
	}
	return row.toDomain(), nil
}
