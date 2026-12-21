package batch

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	runsethandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run_set"
)

type BatchResponse struct {
	ID           uuid.UUID                        `json:"id"`
	CreatedAt    string                           `json:"created_at"`
	Name         string                           `json:"name"`
	Description  *string                          `json:"description,omitempty"`
	RunSetsCount int                              `json:"run_sets_count"`
	Status       domain.AggregateStatus           `json:"status"`
	Counts       runsethandlers.RunCountsResponse `json:"counts"`
}

type BatchDetailResponse struct {
	BatchResponse
	RunSets []runsethandlers.RunSetResponse `json:"run_sets"`
}

func toBatchResponse(s domain.BatchSummary) BatchResponse {
	return BatchResponse{
		ID:           s.ID,
		CreatedAt:    s.CreatedAt.Format(time.RFC3339),
		Name:         s.Name,
		Description:  s.Description,
		RunSetsCount: s.RunSetsCount,
		Status:       domain.ComputeAggregateStatus(s.Counts),
		Counts:       runsethandlers.ToRunCountsResponse(s.Counts),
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
