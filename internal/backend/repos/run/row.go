package run

import (
	"database/sql"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type dbRow struct {
	id           uuid.UUID
	batchID      uuid.NullUUID
	problemID    uuid.UUID
	solverID     uuid.UUID
	status       string
	createdAt    time.Time
	startedAt    sql.NullTime
	finishedAt   sql.NullTime
	runtimeMs    sql.NullInt64
	errorMessage sql.NullString
}

func scanRow(scanner interface{ Scan(dest ...any) error }) (dbRow, error) {
	var r dbRow
	err := scanner.Scan(
		&r.id,
		&r.batchID,
		&r.problemID,
		&r.solverID,
		&r.status,
		&r.createdAt,
		&r.startedAt,
		&r.finishedAt,
		&r.runtimeMs,
		&r.errorMessage,
	)
	return r, err
}

func (r dbRow) toDomain() domain.Run {
	rec := domain.Run{
		ID:        r.id,
		ProblemID: r.problemID,
		SolverID:  r.solverID,
		Status:    domain.RunStatus(r.status),
		CreatedAt: r.createdAt,
	}
	if r.batchID.Valid {
		bid := r.batchID.UUID
		rec.BatchID = &bid
	}
	if r.startedAt.Valid {
		t := r.startedAt.Time
		rec.StartedAt = &t
	}
	if r.finishedAt.Valid {
		t := r.finishedAt.Time
		rec.FinishedAt = &t
	}
	if r.runtimeMs.Valid {
		ms := r.runtimeMs.Int64
		rec.RuntimeMs = &ms
	}
	if r.errorMessage.Valid {
		msg := r.errorMessage.String
		rec.ErrorMessage = &msg
	}
	return rec
}
