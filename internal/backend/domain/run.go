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

type RunSolutionSummary struct {
	SolutionID      uuid.UUID
	MakespanSeconds float64
	Utilization     float64
}

type Run struct {
	ID              uuid.UUID
	RunSetID        uuid.UUID
	RunIndex        int
	BatchID         *uuid.UUID
	ProblemID       uuid.UUID
	SolverID        uuid.UUID
	Status          RunStatus
	CreatedAt       time.Time
	StartedAt       *time.Time
	FinishedAt      *time.Time
	RuntimeMs       *int64
	ErrorMessage    *string
	SolutionSummary *RunSolutionSummary
}

type CreateRunSpec struct {
	RunSetID uuid.UUID
	RunIndex int
}

type ClaimedRun struct {
	RunID     uuid.UUID
	ProblemID uuid.UUID
	SolverID  uuid.UUID
}

type RunFilter struct {
	RunSetID  *uuid.UUID
	BatchID   *uuid.UUID
	ProblemID *uuid.UUID
	SolverID  *uuid.UUID
	Status    string
	Limit     int
	Offset    int
}
