package domain

import (
	"time"

	"github.com/google/uuid"
)

type BatchStatus string

const (
	BatchStatusPending             BatchStatus = "pending"
	BatchStatusRunning             BatchStatus = "running"
	BatchStatusCompleted           BatchStatus = "completed"
	BatchStatusCompletedWithErrors BatchStatus = "completed_with_errors"
	BatchStatusFailed              BatchStatus = "failed"
)

type Batch struct {
	ID          uuid.UUID
	CreatedAt   time.Time
	Name        string
	Description *string
	RunsPerPair int
}

type BatchRunCounts struct {
	Total     int
	Pending   int
	Running   int
	Completed int
	Failed    int
}

type BatchSummary struct {
	Batch
	Counts BatchRunCounts
}

func ComputeBatchStatus(c BatchRunCounts) BatchStatus {
	if c.Total == 0 {
		return BatchStatusPending
	}
	if c.Running > 0 || (c.Pending > 0 && (c.Completed > 0 || c.Failed > 0)) {
		return BatchStatusRunning
	}
	if c.Pending == c.Total {
		return BatchStatusPending
	}
	if c.Completed == c.Total {
		return BatchStatusCompleted
	}
	if c.Failed == c.Total {
		return BatchStatusFailed
	}
	return BatchStatusCompletedWithErrors
}

type BatchFilter struct {
	Query  string
	Limit  int
	Offset int
}
