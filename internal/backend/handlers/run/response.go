package run

import (
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
)

type RunSolutionSummaryResponse struct {
	SolutionID      uuid.UUID `json:"solution_id"`
	MakespanSeconds float64   `json:"makespan_seconds"`
	MakespanDisplay string    `json:"makespan_display"`
	Utilization     float64   `json:"utilization"`
}

type RunResponse struct {
	ID              uuid.UUID                   `json:"id"`
	RunSetID        uuid.UUID                   `json:"run_set_id"`
	RunIndex        int                         `json:"run_index"`
	BatchID         *uuid.UUID                  `json:"batch_id,omitempty"`
	ProblemID       uuid.UUID                   `json:"problem_id"`
	SolverID        uuid.UUID                   `json:"solver_id"`
	Status          domain.RunStatus            `json:"status"`
	CreatedAt       string                      `json:"created_at"`
	StartedAt       *string                     `json:"started_at,omitempty"`
	FinishedAt      *string                     `json:"finished_at,omitempty"`
	RuntimeMs       *int64                      `json:"runtime_ms,omitempty"`
	ErrorMessage    *string                     `json:"error_message,omitempty"`
	SolutionSummary *RunSolutionSummaryResponse `json:"solution_summary,omitempty"`
}

type RunDetailResponse struct {
	RunResponse
	Solution *solution.SolutionResponse `json:"solution"`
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

	var solSummary *RunSolutionSummaryResponse
	if rec.SolutionSummary != nil {
		solSummary = &RunSolutionSummaryResponse{
			SolutionID:      rec.SolutionSummary.SolutionID,
			MakespanSeconds: rec.SolutionSummary.MakespanSeconds,
			MakespanDisplay: solution.FormatSecondsDisplay(rec.SolutionSummary.MakespanSeconds),
			Utilization:     rec.SolutionSummary.Utilization,
		}
	}

	return RunResponse{
		ID:              rec.ID,
		RunSetID:        rec.RunSetID,
		RunIndex:        rec.RunIndex,
		BatchID:         rec.BatchID,
		ProblemID:       rec.ProblemID,
		SolverID:        rec.SolverID,
		Status:          rec.Status,
		CreatedAt:       rec.CreatedAt.Format(time.RFC3339),
		StartedAt:       startedAt,
		FinishedAt:      finishedAt,
		RuntimeMs:       rec.RuntimeMs,
		ErrorMessage:    rec.ErrorMessage,
		SolutionSummary: solSummary,
	}
}
