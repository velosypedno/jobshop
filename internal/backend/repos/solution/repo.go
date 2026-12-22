package solution

import (
	"context"
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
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
	telemetry core.Telemetry,
) (uuid.UUID, error) {
	id := uuid.New()
	createdAt := time.Now()

	scheduleBytes, err := codec.EncodeSolution(sol)
	if err != nil {
		return uuid.Nil, err
	}

	telemetryBytes, err := encodeTelemetry(telemetry)
	if err != nil {
		return uuid.Nil, err
	}

	var telemetryArg any
	if len(telemetryBytes) > 0 {
		telemetryArg = telemetryBytes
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

const selectSolutionWithSolverMeta = `
	SELECT
		s.id,
		s.run_id,
		s.created_at,
		s.makespan_seconds,
		s.utilization,
		s.schedule,
		s.telemetry,
		slv.family,
		slv.subtype,
		slv.version
	FROM solutions s
	INNER JOIN runs r ON r.id = s.run_id
	INNER JOIN run_sets rs ON rs.id = r.run_set_id
	INNER JOIN solvers slv ON slv.id = rs.solver_id
`

func (r *Repo) GetByID(ctx context.Context, id uuid.UUID) (domain.Solution, error) {
	row, err := scanRow(r.db.QueryRowContext(ctx, selectSolutionWithSolverMeta+" WHERE s.id = $1", id))
	if err != nil {
		return domain.Solution{}, err
	}
	return row.toDomain()
}

func (r *Repo) GetByRunID(ctx context.Context, runID uuid.UUID) (domain.Solution, error) {
	row, err := scanRow(r.db.QueryRowContext(ctx, selectSolutionWithSolverMeta+" WHERE s.run_id = $1", runID))
	if err != nil {
		return domain.Solution{}, err
	}
	return row.toDomain()
}
