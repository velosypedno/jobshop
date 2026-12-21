package solution

import (
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/annealing"
	"github.com/velosypedno/jobshop/pkg/dag/solver/ga"
	"github.com/velosypedno/jobshop/pkg/dag/solver/tabu"
)

type annealingStepResponse struct {
	Step                   int     `json:"step"`
	Temperature            float64 `json:"temperature"`
	CurrentMakespanSeconds float64 `json:"current_makespan_seconds"`
	BestMakespanSeconds    float64 `json:"best_makespan_seconds"`
	AcceptanceRate         float64 `json:"acceptance_rate"`
}

type annealingTelemetryResponse struct {
	TotalSteps             int                     `json:"total_steps"`
	TotalEvaluations       int                     `json:"total_evaluations"`
	AcceptedMoves          int                     `json:"accepted_moves"`
	ImprovingMoves         int                     `json:"improving_moves"`
	WorseningAcceptedMoves int                     `json:"worsening_accepted_moves"`
	RejectedMoves          int                     `json:"rejected_moves"`
	Downsampled            bool                    `json:"downsampled"`
	Steps                  []annealingStepResponse `json:"steps"`
}

type gaGenerationResponse struct {
	Generation                int     `json:"generation"`
	BestMakespanSeconds       float64 `json:"best_makespan_seconds"`
	MeanMakespanSeconds       float64 `json:"mean_makespan_seconds"`
	WorstMakespanSeconds      float64 `json:"worst_makespan_seconds"`
	GlobalBestMakespanSeconds float64 `json:"global_best_makespan_seconds"`
}

type gaTelemetryResponse struct {
	TotalGenerations int                    `json:"total_generations"`
	TotalEvaluations int                    `json:"total_evaluations"`
	Downsampled      bool                   `json:"downsampled"`
	Generations      []gaGenerationResponse `json:"generations"`
}

type tabuIterationResponse struct {
	Iteration              int     `json:"iteration"`
	CurrentMakespanSeconds float64 `json:"current_makespan_seconds"`
	BestMakespanSeconds    float64 `json:"best_makespan_seconds"`
	ActiveTabuCount        int     `json:"active_tabu_count"`
	AspirationUsed         bool    `json:"aspiration_used"`
}

type tabuTelemetryResponse struct {
	TotalIterations     int                     `json:"total_iterations"`
	TotalEvaluations    int                     `json:"total_evaluations"`
	AspirationOverrides int                     `json:"aspiration_overrides"`
	TabuBlockedMoves    int                     `json:"tabu_blocked_moves"`
	Downsampled         bool                    `json:"downsampled"`
	Iterations          []tabuIterationResponse `json:"iterations"`
}

func toTelemetryResponse(tel core.Telemetry) any {
	if tel == nil {
		return nil
	}

	switch t := tel.(type) {
	case annealing.Telemetry:
		steps := make([]annealingStepResponse, len(t.Steps))
		for i, s := range t.Steps {
			steps[i] = annealingStepResponse{
				Step:                   s.Step,
				Temperature:            s.Temperature,
				CurrentMakespanSeconds: s.CurrentMakespanSeconds,
				BestMakespanSeconds:    s.BestMakespanSeconds,
				AcceptanceRate:         s.AcceptanceRate,
			}
		}
		return annealingTelemetryResponse{
			TotalSteps:             t.TotalSteps,
			TotalEvaluations:       t.TotalEvaluations,
			AcceptedMoves:          t.AcceptedMoves,
			ImprovingMoves:         t.ImprovingMoves,
			WorseningAcceptedMoves: t.WorseningAcceptedMoves,
			RejectedMoves:          t.RejectedMoves,
			Downsampled:            t.Downsampled,
			Steps:                  steps,
		}

	case ga.Telemetry:
		gens := make([]gaGenerationResponse, len(t.Generations))
		for i, g := range t.Generations {
			gens[i] = gaGenerationResponse{
				Generation:                g.Generation,
				BestMakespanSeconds:       g.BestMakespanSeconds,
				MeanMakespanSeconds:       g.MeanMakespanSeconds,
				WorstMakespanSeconds:      g.WorstMakespanSeconds,
				GlobalBestMakespanSeconds: g.GlobalBestMakespanSeconds,
			}
		}
		return gaTelemetryResponse{
			TotalGenerations: t.TotalGenerations,
			TotalEvaluations: t.TotalEvaluations,
			Downsampled:      t.Downsampled,
			Generations:      gens,
		}

	case tabu.Telemetry:
		iters := make([]tabuIterationResponse, len(t.Iterations))
		for i, it := range t.Iterations {
			iters[i] = tabuIterationResponse{
				Iteration:              it.Iteration,
				CurrentMakespanSeconds: it.CurrentMakespanSeconds,
				BestMakespanSeconds:    it.BestMakespanSeconds,
				ActiveTabuCount:        it.ActiveTabuCount,
				AspirationUsed:         it.AspirationUsed,
			}
		}
		return tabuTelemetryResponse{
			TotalIterations:     t.TotalIterations,
			TotalEvaluations:    t.TotalEvaluations,
			AspirationOverrides: t.AspirationOverrides,
			TabuBlockedMoves:    t.TabuBlockedMoves,
			Downsampled:         t.Downsampled,
			Iterations:          iters,
		}

	default:
		return nil
	}
}
