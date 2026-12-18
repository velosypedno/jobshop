package run

import (
	"time"

	"github.com/google/uuid"
)

type Status string

const (
	StatusPending   Status = "pending"
	StatusRunning   Status = "running"
	StatusCompleted Status = "completed"
	StatusFailed    Status = "failed"
)

func (s Status) IsValid() bool {
	switch s {
	case StatusPending, StatusRunning, StatusCompleted, StatusFailed:
		return true
	default:
		return false
	}
}

type Record struct {
	ID           uuid.UUID
	BatchID      *uuid.UUID
	ProblemID    uuid.UUID
	SolverID     uuid.UUID
	Status       Status
	CreatedAt    time.Time
	StartedAt    *time.Time
	FinishedAt   *time.Time
	RuntimeMs    *int64
	ErrorMessage *string
}

type CreateSpec struct {
	BatchID   *uuid.UUID
	ProblemID uuid.UUID
	SolverID  uuid.UUID
}

type Filter struct {
	BatchID   *uuid.UUID
	ProblemID *uuid.UUID
	SolverID  *uuid.UUID
	Status    string
	Limit     int
	Offset    int
}
