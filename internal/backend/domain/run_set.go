package domain

import (
	"time"

	"github.com/google/uuid"
)

type AggregateStatus string

const (
	AggregateStatusPending             AggregateStatus = "pending"
	AggregateStatusRunning             AggregateStatus = "running"
	AggregateStatusCompleted           AggregateStatus = "completed"
	AggregateStatusCompletedWithErrors AggregateStatus = "completed_with_errors"
	AggregateStatusFailed              AggregateStatus = "failed"
)

type RunCounts struct {
	Total     int
	Pending   int
	Running   int
	Completed int
	Failed    int
}

func ComputeAggregateStatus(c RunCounts) AggregateStatus {
	if c.Total == 0 {
		return AggregateStatusPending
	}
	if c.Running > 0 || (c.Pending > 0 && (c.Completed > 0 || c.Failed > 0)) {
		return AggregateStatusRunning
	}
	if c.Pending == c.Total {
		return AggregateStatusPending
	}
	if c.Completed == c.Total {
		return AggregateStatusCompleted
	}
	if c.Failed == c.Total {
		return AggregateStatusFailed
	}
	return AggregateStatusCompletedWithErrors
}

type RunSet struct {
	ID          uuid.UUID
	BatchID     *uuid.UUID
	ProblemID   uuid.UUID
	SolverID    uuid.UUID
	CreatedAt   time.Time
	Name        *string
	Description *string
	PlannedRuns int
}

type CreateRunSetSpec struct {
	BatchID     *uuid.UUID
	ProblemID   uuid.UUID
	SolverID    uuid.UUID
	Name        *string
	Description *string
	PlannedRuns int
}

type BatchRunSetMember struct {
	ProblemID   uuid.UUID
	SolverID    uuid.UUID
	PlannedRuns int
}

type RunSetStats struct {
	BestMakespanSeconds   float64
	MedianMakespanSeconds float64
	MeanMakespanSeconds   float64
	WorstMakespanSeconds  float64
	MeanUtilization       float64
	MeanRuntimeMs         float64
	BestRunID             *uuid.UUID
}

type RunSetSummary struct {
	RunSet
	Counts RunCounts
	Stats  *RunSetStats
}

type RunMetricPoint struct {
	RunID           uuid.UUID
	RunIndex        int
	MakespanSeconds float64
	Utilization     float64
	RuntimeMs       int64
}

type RunSetFilter struct {
	BatchID    *uuid.UUID
	ProblemID  *uuid.UUID
	SolverID   *uuid.UUID
	Standalone *bool
	Query      string
	Limit      int
	Offset     int
}
