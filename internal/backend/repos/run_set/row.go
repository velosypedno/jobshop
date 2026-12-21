package runset

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type dbRow struct {
	id                    uuid.UUID
	batchID               uuid.NullUUID
	problemID             uuid.UUID
	solverID              uuid.UUID
	createdAt             time.Time
	name                  sql.NullString
	description           sql.NullString
	plannedRuns           int
	total                 int
	pending               int
	running               int
	completed             int
	failed                int
	bestMakespanSeconds   sql.NullFloat64
	medianMakespanSeconds sql.NullFloat64
	meanMakespanSeconds   sql.NullFloat64
	worstMakespanSeconds  sql.NullFloat64
	meanUtilization       sql.NullFloat64
	meanRuntimeMs         sql.NullFloat64
	bestRunID             uuid.NullUUID
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.batchID,
		&r.problemID,
		&r.solverID,
		&r.createdAt,
		&r.name,
		&r.description,
		&r.plannedRuns,
		&r.total,
		&r.pending,
		&r.running,
		&r.completed,
		&r.failed,
		&r.bestMakespanSeconds,
		&r.medianMakespanSeconds,
		&r.meanMakespanSeconds,
		&r.worstMakespanSeconds,
		&r.meanUtilization,
		&r.meanRuntimeMs,
		&r.bestRunID,
	)
	return r, err
}

func (r dbRow) toDomain() domain.RunSetSummary {
	rs := domain.RunSet{
		ID:          r.id,
		ProblemID:   r.problemID,
		SolverID:    r.solverID,
		CreatedAt:   r.createdAt,
		PlannedRuns: r.plannedRuns,
	}
	if r.batchID.Valid {
		bid := r.batchID.UUID
		rs.BatchID = &bid
	}
	if r.name.Valid {
		name := r.name.String
		rs.Name = &name
	}
	if r.description.Valid {
		desc := r.description.String
		rs.Description = &desc
	}

	var stats *domain.RunSetStats
	if r.bestMakespanSeconds.Valid {
		st := domain.RunSetStats{
			BestMakespanSeconds:   r.bestMakespanSeconds.Float64,
			MedianMakespanSeconds: r.medianMakespanSeconds.Float64,
			MeanMakespanSeconds:   r.meanMakespanSeconds.Float64,
			WorstMakespanSeconds:  r.worstMakespanSeconds.Float64,
			MeanUtilization:       r.meanUtilization.Float64,
			MeanRuntimeMs:         r.meanRuntimeMs.Float64,
		}
		if r.bestRunID.Valid {
			rid := r.bestRunID.UUID
			st.BestRunID = &rid
		}
		stats = &st
	}

	return domain.RunSetSummary{
		RunSet: rs,
		Counts: domain.RunCounts{
			Total:     r.total,
			Pending:   r.pending,
			Running:   r.running,
			Completed: r.completed,
			Failed:    r.failed,
		},
		Stats: stats,
	}
}
