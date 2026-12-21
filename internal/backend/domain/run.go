package domain

import (
	"time"

	"github.com/google/uuid"
)

type RunStatus string

const (
	RunStatusPending   RunStatus = "pending"
	RunStatusRunning   RunStatus = "running"
	RunStatusCompleted RunStatus = "completed"
	RunStatusFailed    RunStatus = "failed"
)

func (s RunStatus) IsValid() bool {
	switch s {
	case RunStatusPending, RunStatusRunning, RunStatusCompleted, RunStatusFailed:
		return true
	default:
		return false
	}
}

type Run struct {
	ID           uuid.UUID
	BatchID      *uuid.UUID
	ProblemID    uuid.UUID
	SolverID     uuid.UUID
	Status       RunStatus
	CreatedAt    time.Time
	StartedAt    *time.Time
	FinishedAt   *time.Time
	RuntimeMs    *int64
	ErrorMessage *string
}

type CreateRunSpec struct {
	BatchID   *uuid.UUID
	ProblemID uuid.UUID
	SolverID  uuid.UUID
}

type RunFilter struct {
	BatchID   *uuid.UUID
	ProblemID *uuid.UUID
	SolverID  *uuid.UUID
	Status    string
	Limit     int
	Offset    int
}
