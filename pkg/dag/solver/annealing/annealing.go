package annealing

import (
	"math"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/telemetry"
)

type StepTelemetry struct {
	Step                   int
	Temperature            float64
	CurrentMakespanSeconds float64
	BestMakespanSeconds    float64
	AcceptanceRate         float64
}

type Telemetry struct {
	meta                   core.SolverMeta
	TotalSteps             int
	TotalEvaluations       int
	AcceptedMoves          int
	ImprovingMoves         int
	WorseningAcceptedMoves int
	RejectedMoves          int
	Downsampled            bool
	Steps                  []StepTelemetry
}

func NewTelemetry(
	meta core.SolverMeta,
	totalSteps int,
	totalEvaluations int,
	acceptedMoves int,
	improvingMoves int,
	worseningAcceptedMoves int,
	rejectedMoves int,
	downsampled bool,
	steps []StepTelemetry,
) Telemetry {
	return Telemetry{
		meta:                   meta,
		TotalSteps:             totalSteps,
		TotalEvaluations:       totalEvaluations,
		AcceptedMoves:          acceptedMoves,
		ImprovingMoves:         improvingMoves,
		WorseningAcceptedMoves: worseningAcceptedMoves,
		RejectedMoves:          rejectedMoves,
		Downsampled:            downsampled,
		Steps:                  steps,
	}
}

var _ core.Telemetry = Telemetry{}

func (t Telemetry) TelemetryMeta() core.SolverMeta {
	if t.meta.Family == "" {
		return DefaultMeta
	}
	return t.meta
}

type annealingConfig struct {
	meta        core.SolverMeta
	initialTemp float64
	minTemp     float64
	alpha       float64
	iterations  int
	swapsFn     func(temp float64) int
}

func runAnnealing(problem *core.Problem, cfg annealingConfig) core.SolveResult {
	simulator := sim.NewFactorySimulator(problem)
	n := simulator.TotalOperations()
	if n == 0 {
		return core.SolveResult{Solution: core.NewSolution()}
	}
	if n == 1 {
		res := simulator.Simulate([]float64{0})
		return core.SolveResult{
			Solution: res.Solution,
			Telemetry: Telemetry{
				meta:             cfg.meta,
				TotalSteps:       0,
				TotalEvaluations: 1,
				Steps:            []StepTelemetry{},
			},
		}
	}

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	currentEval := simulator.Evaluate(currentWeights)
	bestWeights := currentWeights
	bestEval := currentEval
	totalEvals := 1

	if cfg.alpha <= 0 || cfg.alpha >= 1 || cfg.minTemp <= 0 || cfg.initialTemp <= cfg.minTemp || cfg.iterations <= 0 {
		bestRes := simulator.Simulate(bestWeights)
		return core.SolveResult{
			Solution: bestRes.Solution,
			Telemetry: Telemetry{
				meta:             cfg.meta,
				TotalSteps:       0,
				TotalEvaluations: totalEvals,
				Steps:            []StepTelemetry{},
			},
		}
	}

	var (
		acceptedTotal  int
		improvingTotal int
		worseningTotal int
		rejectedTotal  int
		rawSteps       []StepTelemetry
		improvedAtStep []bool
	)

	temp := cfg.initialTemp
	stepIdx := 0
	for temp > cfg.minTemp {
		stepIdx++
		stepAccepted := 0
		stepBestImproved := false
		swaps := cfg.swapsFn(temp)

		for i := 0; i < cfg.iterations; i++ {
			nextWeights := mutateWeights(currentWeights, swaps)
			nextEval := simulator.Evaluate(nextWeights)
			totalEvals++

			isImproving := nextEval.Cost < currentEval.Cost
			if shouldAccept(currentEval.Cost, nextEval.Cost, temp) {
				stepAccepted++
				acceptedTotal++
				if isImproving {
					improvingTotal++
				} else {
					worseningTotal++
				}
				currentWeights = nextWeights
				currentEval = nextEval
				if currentEval.Cost < bestEval.Cost {
					bestWeights = currentWeights
					bestEval = currentEval
					stepBestImproved = true
				}
			} else {
				rejectedTotal++
			}
		}

		rawSteps = append(rawSteps, StepTelemetry{
			Step:                   stepIdx,
			Temperature:            temp,
			CurrentMakespanSeconds: currentEval.Cost,
			BestMakespanSeconds:    bestEval.Cost,
			AcceptanceRate:         float64(stepAccepted) / float64(cfg.iterations),
		})
		improvedAtStep = append(improvedAtStep, stepBestImproved)

		temp *= cfg.alpha
	}

	sampledSteps, downsampled := telemetry.Downsample(rawSteps, telemetry.DefaultMaxPoints, func(i int) bool {
		return improvedAtStep[i]
	})

	bestRes := simulator.Simulate(bestWeights)

	return core.SolveResult{
		Solution: bestRes.Solution,
		Telemetry: Telemetry{
			meta:                   cfg.meta,
			TotalSteps:             len(rawSteps),
			TotalEvaluations:       totalEvals,
			AcceptedMoves:          acceptedTotal,
			ImprovingMoves:         improvingTotal,
			WorseningAcceptedMoves: worseningTotal,
			RejectedMoves:          rejectedTotal,
			Downsampled:            downsampled,
			Steps:                  sampledSteps,
		},
	}
}

func mutateWeights(weights []float64, swaps int) []float64 {
	next := make([]float64, len(weights))
	copy(next, weights)

	if swaps <= 0 {
		swaps = 1
	}

	n := len(next)
	for i := 0; i < swaps; i++ {
		idx1 := rand.IntN(n)
		idx2 := rand.IntN(n)
		next[idx1], next[idx2] = next[idx2], next[idx1]
	}

	return next
}

func shouldAccept(current, next, temp float64) bool {
	if next < current {
		return true
	}
	probability := math.Exp((current - next) / temp)
	return rand.Float64() < probability
}
