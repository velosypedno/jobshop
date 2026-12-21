package run

import (
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
)

type RunResponse struct {
	ID           uuid.UUID        `json:"id"`
	BatchID      *uuid.UUID       `json:"batch_id,omitempty"`
	ProblemID    uuid.UUID        `json:"problem_id"`
	SolverID     uuid.UUID        `json:"solver_id"`
	Status       domain.RunStatus `json:"status"`
	CreatedAt    string           `json:"created_at"`
	StartedAt    *string          `json:"started_at,omitempty"`
	FinishedAt   *string          `json:"finished_at,omitempty"`
	RuntimeMs    *int64           `json:"runtime_ms,omitempty"`
	ErrorMessage *string          `json:"error_message,omitempty"`
}

type RunDetailResponse struct {
	RunResponse
	Solutions []solution.SolutionResponse `json:"solutions"`
}

func ToRunResponse(rec domain.Run) RunResponse {
	var startedAt, finishedAt *string
	if rec.StartedAt != nil {
		s := rec.StartedAt.Format(time.RFC3339)
		startedAt = &s
	}
	if rec.FinishedAt != nil {
		s := rec.FinishedAt.Format(time.RFC3339)
		finishedAt = &s
	}

	return RunResponse{
		ID:           rec.ID,
		BatchID:      rec.BatchID,
		ProblemID:    rec.ProblemID,
		SolverID:     rec.SolverID,
		Status:       rec.Status,
		CreatedAt:    rec.CreatedAt.Format(time.RFC3339),
		StartedAt:    startedAt,
		FinishedAt:   finishedAt,
		RuntimeMs:    rec.RuntimeMs,
		ErrorMessage: rec.ErrorMessage,
	}
}
