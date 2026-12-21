package runset

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
)

type RunCountsResponse struct {
	Total     int `json:"total"`
	Pending   int `json:"pending"`
	Running   int `json:"running"`
	Completed int `json:"completed"`
	Failed    int `json:"failed"`
}

type RunSetStatsResponse struct {
	BestMakespanSeconds   float64    `json:"best_makespan_seconds"`
	BestMakespanDisplay   string     `json:"best_makespan_display"`
	MedianMakespanSeconds float64    `json:"median_makespan_seconds"`
	MedianMakespanDisplay string     `json:"median_makespan_display"`
	MeanMakespanSeconds   float64    `json:"mean_makespan_seconds"`
	MeanMakespanDisplay   string     `json:"mean_makespan_display"`
	WorstMakespanSeconds  float64    `json:"worst_makespan_seconds"`
	WorstMakespanDisplay  string     `json:"worst_makespan_display"`
	MeanUtilization       float64    `json:"mean_utilization"`
	MeanRuntimeMs         float64    `json:"mean_runtime_ms"`
	BestRunID             *uuid.UUID `json:"best_run_id,omitempty"`
}

type RunSetResponse struct {
	ID          uuid.UUID              `json:"id"`
	BatchID     *uuid.UUID             `json:"batch_id,omitempty"`
	ProblemID   uuid.UUID              `json:"problem_id"`
	SolverID    uuid.UUID              `json:"solver_id"`
	CreatedAt   string                 `json:"created_at"`
	Name        *string                `json:"name,omitempty"`
	Description *string                `json:"description,omitempty"`
	PlannedRuns int                    `json:"planned_runs"`
	Status      domain.AggregateStatus `json:"status"`
	Counts      RunCountsResponse      `json:"counts"`
	Stats       *RunSetStatsResponse   `json:"stats,omitempty"`
}

type RunSetDetailResponse struct {
	RunSetResponse
	Runs []runhandlers.RunResponse `json:"runs"`
}

func ToRunCountsResponse(c domain.RunCounts) RunCountsResponse {
	return RunCountsResponse{
		Total:     c.Total,
		Pending:   c.Pending,
		Running:   c.Running,
		Completed: c.Completed,
		Failed:    c.Failed,
	}
}

func ToRunSetResponse(s domain.RunSetSummary) RunSetResponse {
	var stats *RunSetStatsResponse
	if s.Stats != nil {
		stats = &RunSetStatsResponse{
			BestMakespanSeconds:   s.Stats.BestMakespanSeconds,
			BestMakespanDisplay:   solution.FormatSecondsDisplay(s.Stats.BestMakespanSeconds),
			MedianMakespanSeconds: s.Stats.MedianMakespanSeconds,
			MedianMakespanDisplay: solution.FormatSecondsDisplay(s.Stats.MedianMakespanSeconds),
			MeanMakespanSeconds:   s.Stats.MeanMakespanSeconds,
			MeanMakespanDisplay:   solution.FormatSecondsDisplay(s.Stats.MeanMakespanSeconds),
			WorstMakespanSeconds:  s.Stats.WorstMakespanSeconds,
			WorstMakespanDisplay:  solution.FormatSecondsDisplay(s.Stats.WorstMakespanSeconds),
			MeanUtilization:       s.Stats.MeanUtilization,
			MeanRuntimeMs:         s.Stats.MeanRuntimeMs,
			BestRunID:             s.Stats.BestRunID,
		}
	}

	return RunSetResponse{
		ID:          s.ID,
		BatchID:     s.BatchID,
		ProblemID:   s.ProblemID,
		SolverID:    s.SolverID,
		CreatedAt:   s.CreatedAt.Format(time.RFC3339),
		Name:        s.Name,
		Description: s.Description,
		PlannedRuns: s.PlannedRuns,
		Status:      domain.ComputeAggregateStatus(s.Counts),
		Counts:      ToRunCountsResponse(s.Counts),
		Stats:       stats,
	}
}

func normalizeOptionalText(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}
