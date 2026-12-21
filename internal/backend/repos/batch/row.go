package batch

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type dbRow struct {
	id          uuid.UUID
	createdAt   time.Time
	name        string
	description sql.NullString
	runsPerPair int
	total       int
	pending     int
	running     int
	completed   int
	failed      int
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.createdAt,
		&r.name,
		&r.description,
		&r.runsPerPair,
		&r.total,
		&r.pending,
		&r.running,
		&r.completed,
		&r.failed,
	)
	return r, err
}

func (r dbRow) toDomain() domain.BatchSummary {
	rec := domain.Batch{
		ID:          r.id,
		CreatedAt:   r.createdAt,
		Name:        r.name,
		RunsPerPair: r.runsPerPair,
	}
	if r.description.Valid {
		desc := r.description.String
		rec.Description = &desc
	}
	return domain.BatchSummary{
		Batch: rec,
		Counts: domain.BatchRunCounts{
			Total:     r.total,
			Pending:   r.pending,
			Running:   r.running,
			Completed: r.completed,
			Failed:    r.failed,
		},
	}
}
