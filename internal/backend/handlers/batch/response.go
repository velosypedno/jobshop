package batch

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
)

type BatchRunCountsResponse struct {
	Total     int `json:"total"`
	Pending   int `json:"pending"`
	Running   int `json:"running"`
	Completed int `json:"completed"`
	Failed    int `json:"failed"`
}

type BatchResponse struct {
	ID          uuid.UUID              `json:"id"`
	CreatedAt   string                 `json:"created_at"`
	Name        string                 `json:"name"`
	Description *string                `json:"description,omitempty"`
	RunsPerPair int                    `json:"runs_per_pair"`
	Status      domain.BatchStatus     `json:"status"`
	Counts      BatchRunCountsResponse `json:"counts"`
}

type BatchDetailResponse struct {
	BatchResponse
	Runs []runhandlers.RunResponse `json:"runs"`
}

func toBatchResponse(s domain.BatchSummary) BatchResponse {
	return BatchResponse{
		ID:          s.ID,
		CreatedAt:   s.CreatedAt.Format(time.RFC3339),
		Name:        s.Name,
		Description: s.Description,
		RunsPerPair: s.RunsPerPair,
		Status:      domain.ComputeBatchStatus(s.Counts),
		Counts: BatchRunCountsResponse{
			Total:     s.Counts.Total,
			Pending:   s.Counts.Pending,
			Running:   s.Counts.Running,
			Completed: s.Counts.Completed,
			Failed:    s.Counts.Failed,
		},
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
