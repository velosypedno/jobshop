package batch

import (
	"strings"
	"time"

	"github.com/google/uuid"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
	batchrepo "github.com/velosypedno/jobshop/internal/backend/repos/batch"
)

type BatchStatus string

const (
	BatchStatusPending             BatchStatus = "pending"
	BatchStatusRunning             BatchStatus = "running"
	BatchStatusCompleted           BatchStatus = "completed"
	BatchStatusCompletedWithErrors BatchStatus = "completed_with_errors"
	BatchStatusFailed              BatchStatus = "failed"
)

func ComputeBatchStatus(c batchrepo.RunCounts) BatchStatus {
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

type BatchResponse struct {
	ID          uuid.UUID           `json:"id"`
	CreatedAt   string              `json:"created_at"`
	Name        string              `json:"name"`
	Description *string             `json:"description,omitempty"`
	RunsPerPair int                 `json:"runs_per_pair"`
	Status      BatchStatus         `json:"status"`
	Counts      batchrepo.RunCounts `json:"counts"`
}

type BatchDetailResponse struct {
	BatchResponse
	Runs []runhandlers.RunResponse `json:"runs"`
}

func toBatchResponse(s batchrepo.Summary) BatchResponse {
	return BatchResponse{
		ID:          s.ID,
		CreatedAt:   s.CreatedAt.Format(time.RFC3339),
		Name:        s.Name,
		Description: s.Description,
		RunsPerPair: s.RunsPerPair,
		Status:      ComputeBatchStatus(s.Counts),
		Counts:      s.Counts,
	}
}

func normalizeOptionalDescription(desc *string) *string {
	if desc == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*desc)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}
