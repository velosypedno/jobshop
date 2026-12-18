package batch

import (
	"strings"
	"time"

	"github.com/google/uuid"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
	"github.com/velosypedno/jobshop/internal/backend/repos"
)

type BatchResponse struct {
	ID          uuid.UUID            `json:"id"`
	CreatedAt   string               `json:"created_at"`
	Name        string               `json:"name"`
	Description *string              `json:"description,omitempty"`
	RunsPerPair int                  `json:"runs_per_pair"`
	Status      repos.BatchStatus    `json:"status"`
	Counts      repos.BatchRunCounts `json:"counts"`
}

type BatchDetailResponse struct {
	BatchResponse
	Runs []runhandlers.RunResponse `json:"runs"`
}

func toBatchResponse(rec repos.BatchRecord) BatchResponse {
	return BatchResponse{
		ID:          rec.ID,
		CreatedAt:   rec.CreatedAt.Format(time.RFC3339),
		Name:        rec.Name,
		Description: rec.Description,
		RunsPerPair: rec.RunsPerPair,
		Status:      rec.Status,
		Counts:      rec.Counts,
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
