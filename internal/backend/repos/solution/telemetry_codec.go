package solution

import (
	"encoding/json"
	"fmt"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/annealing"
	"github.com/velosypedno/jobshop/pkg/dag/solver/ga"
	"github.com/velosypedno/jobshop/pkg/dag/solver/tabu"
)

type dbAnnealingStep struct {
	Step                   int     `json:"step"`
	Temperature            float64 `json:"temperature"`
	CurrentMakespanSeconds float64 `json:"current_makespan_seconds"`
	BestMakespanSeconds    float64 `json:"best_makespan_seconds"`
	AcceptanceRate         float64 `json:"acceptance_rate"`
}

type dbAnnealingTelemetry struct {
	TotalSteps             int               `json:"total_steps"`
	TotalEvaluations       int               `json:"total_evaluations"`
	AcceptedMoves          int               `json:"accepted_moves"`
	ImprovingMoves         int               `json:"improving_moves"`
	WorseningAcceptedMoves int               `json:"worsening_accepted_moves"`
	RejectedMoves          int               `json:"rejected_moves"`
	Downsampled            bool              `json:"downsampled"`
	Steps                  []dbAnnealingStep `json:"steps"`
}

type dbGaGeneration struct {
	Generation                int     `json:"generation"`
	BestMakespanSeconds       float64 `json:"best_makespan_seconds"`
	MeanMakespanSeconds       float64 `json:"mean_makespan_seconds"`
	WorstMakespanSeconds      float64 `json:"worst_makespan_seconds"`
	GlobalBestMakespanSeconds float64 `json:"global_best_makespan_seconds"`
}

type dbGaTelemetry struct {
	TotalGenerations int              `json:"total_generations"`
	TotalEvaluations int              `json:"total_evaluations"`
	Downsampled      bool             `json:"downsampled"`
	Generations      []dbGaGeneration `json:"generations"`
}

type dbTabuIteration struct {
	Iteration              int     `json:"iteration"`
	CurrentMakespanSeconds float64 `json:"current_makespan_seconds"`
	BestMakespanSeconds    float64 `json:"best_makespan_seconds"`
	ActiveTabuCount        int     `json:"active_tabu_count"`
	AspirationUsed         bool    `json:"aspiration_used"`
}

type dbTabuTelemetry struct {
	TotalIterations     int               `json:"total_iterations"`
	TotalEvaluations    int               `json:"total_evaluations"`
	AspirationOverrides int               `json:"aspiration_overrides"`
	TabuBlockedMoves    int               `json:"tabu_blocked_moves"`
	Downsampled         bool              `json:"downsampled"`
	Iterations          []dbTabuIteration `json:"iterations"`
}

func encodeTelemetry(tel core.Telemetry) ([]byte, error) {
	if tel == nil {
		return nil, nil
	}

	switch t := tel.(type) {
	case annealing.Telemetry:
		steps := make([]dbAnnealingStep, len(t.Steps))
		for i, s := range t.Steps {
			steps[i] = dbAnnealingStep{
				Step:                   s.Step,
				Temperature:            s.Temperature,
				CurrentMakespanSeconds: s.CurrentMakespanSeconds,
				BestMakespanSeconds:    s.BestMakespanSeconds,
				AcceptanceRate:         s.AcceptanceRate,
			}
		}
		return json.Marshal(dbAnnealingTelemetry{
			TotalSteps:             t.TotalSteps,
			TotalEvaluations:       t.TotalEvaluations,
			AcceptedMoves:          t.AcceptedMoves,
			ImprovingMoves:         t.ImprovingMoves,
			WorseningAcceptedMoves: t.WorseningAcceptedMoves,
			RejectedMoves:          t.RejectedMoves,
			Downsampled:            t.Downsampled,
			Steps:                  steps,
		})

	case ga.Telemetry:
		gens := make([]dbGaGeneration, len(t.Generations))
		for i, g := range t.Generations {
			gens[i] = dbGaGeneration{
				Generation:                g.Generation,
				BestMakespanSeconds:       g.BestMakespanSeconds,
				MeanMakespanSeconds:       g.MeanMakespanSeconds,
				WorstMakespanSeconds:      g.WorstMakespanSeconds,
				GlobalBestMakespanSeconds: g.GlobalBestMakespanSeconds,
			}
		}
		return json.Marshal(dbGaTelemetry{
			TotalGenerations: t.TotalGenerations,
			TotalEvaluations: t.TotalEvaluations,
			Downsampled:      t.Downsampled,
			Generations:      gens,
		})

	case tabu.Telemetry:
		iters := make([]dbTabuIteration, len(t.Iterations))
		for i, it := range t.Iterations {
			iters[i] = dbTabuIteration{
				Iteration:              it.Iteration,
				CurrentMakespanSeconds: it.CurrentMakespanSeconds,
				BestMakespanSeconds:    it.BestMakespanSeconds,
				ActiveTabuCount:        it.ActiveTabuCount,
				AspirationUsed:         it.AspirationUsed,
			}
		}
		return json.Marshal(dbTabuTelemetry{
			TotalIterations:     t.TotalIterations,
			TotalEvaluations:    t.TotalEvaluations,
			AspirationOverrides: t.AspirationOverrides,
			TabuBlockedMoves:    t.TabuBlockedMoves,
			Downsampled:         t.Downsampled,
			Iterations:          iters,
		})

	default:
		return nil, fmt.Errorf("unsupported telemetry type for solver %s", tel.TelemetryMeta())
	}
}

func decodeTelemetry(meta core.SolverMeta, raw []byte) (core.Telemetry, error) {
	if len(raw) == 0 {
		return nil, nil
	}

	switch meta {
	case annealing.DefaultMeta:
		var dto dbAnnealingTelemetry
		if err := json.Unmarshal(raw, &dto); err != nil {
			return nil, fmt.Errorf("decode annealing telemetry: %w", err)
		}
		steps := make([]annealing.StepTelemetry, len(dto.Steps))
		for i, s := range dto.Steps {
			steps[i] = annealing.StepTelemetry{
				Step:                   s.Step,
				Temperature:            s.Temperature,
				CurrentMakespanSeconds: s.CurrentMakespanSeconds,
				BestMakespanSeconds:    s.BestMakespanSeconds,
				AcceptanceRate:         s.AcceptanceRate,
			}
		}
		return annealing.Telemetry{
			TotalSteps:             dto.TotalSteps,
			TotalEvaluations:       dto.TotalEvaluations,
			AcceptedMoves:          dto.AcceptedMoves,
			ImprovingMoves:         dto.ImprovingMoves,
			WorseningAcceptedMoves: dto.WorseningAcceptedMoves,
			RejectedMoves:          dto.RejectedMoves,
			Downsampled:            dto.Downsampled,
			Steps:                  steps,
		}, nil

	case ga.DefaultMeta:
		var dto dbGaTelemetry
		if err := json.Unmarshal(raw, &dto); err != nil {
			return nil, fmt.Errorf("decode ga telemetry: %w", err)
		}
		gens := make([]ga.GenerationTelemetry, len(dto.Generations))
		for i, g := range dto.Generations {
			gens[i] = ga.GenerationTelemetry{
				Generation:                g.Generation,
				BestMakespanSeconds:       g.BestMakespanSeconds,
				MeanMakespanSeconds:       g.MeanMakespanSeconds,
				WorstMakespanSeconds:      g.WorstMakespanSeconds,
				GlobalBestMakespanSeconds: g.GlobalBestMakespanSeconds,
			}
		}
		return ga.Telemetry{
			TotalGenerations: dto.TotalGenerations,
			TotalEvaluations: dto.TotalEvaluations,
			Downsampled:      dto.Downsampled,
			Generations:      gens,
		}, nil

	case tabu.DefaultMeta:
		var dto dbTabuTelemetry
		if err := json.Unmarshal(raw, &dto); err != nil {
			return nil, fmt.Errorf("decode tabu telemetry: %w", err)
		}
		iters := make([]tabu.IterationTelemetry, len(dto.Iterations))
		for i, it := range dto.Iterations {
			iters[i] = tabu.IterationTelemetry{
				Iteration:              it.Iteration,
				CurrentMakespanSeconds: it.CurrentMakespanSeconds,
				BestMakespanSeconds:    it.BestMakespanSeconds,
				ActiveTabuCount:        it.ActiveTabuCount,
				AspirationUsed:         it.AspirationUsed,
			}
		}
		return tabu.Telemetry{
			TotalIterations:     dto.TotalIterations,
			TotalEvaluations:    dto.TotalEvaluations,
			AspirationOverrides: dto.AspirationOverrides,
			TabuBlockedMoves:    dto.TabuBlockedMoves,
			Downsampled:         dto.Downsampled,
			Iterations:          iters,
		}, nil

	default:
		return nil, nil
	}
}
