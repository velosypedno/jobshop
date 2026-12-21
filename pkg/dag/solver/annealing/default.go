package annealing

import (
	"fmt"
	"math"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/telemetry"
)

type StepTelemetry struct {
	Step                   int     `json:"step"`
	Temperature            float64 `json:"temperature"`
	CurrentMakespanSeconds float64 `json:"current_makespan_seconds"`
	BestMakespanSeconds    float64 `json:"best_makespan_seconds"`
	AcceptanceRate         float64 `json:"acceptance_rate"`
}

type Telemetry struct {
	TotalSteps             int             `json:"total_steps"`
	TotalEvaluations       int             `json:"total_evaluations"`
	AcceptedMoves          int             `json:"accepted_moves"`
	ImprovingMoves         int             `json:"improving_moves"`
	WorseningAcceptedMoves int             `json:"worsening_accepted_moves"`
	RejectedMoves          int             `json:"rejected_moves"`
	Downsampled            bool            `json:"downsampled"`
	Steps                  []StepTelemetry `json:"steps"`
}

var _ core.Telemetry = Telemetry{}

func (Telemetry) TelemetryMeta() core.SolverMeta {
	return DefaultMeta
}

// DefaultMeta is the immutable identity of the default Simulated Annealing solver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var DefaultMeta = core.SolverMeta{
	Family:  core.SolverFamilySimulatedAnnealing,
	Subtype: "default",
	Version: "2026.12.17.1",
}

type DefaultSolver struct {
	InitialTemp      float64
	MinTemp          float64
	Alpha            float64
	Iterations       int
	SwapsPerMutation int
	name             string
}

func NewDefault(initialTemp, minTemp, alpha float64, iterations, swaps int, name string) *DefaultSolver {
	return &DefaultSolver{
		InitialTemp:      initialTemp,
		MinTemp:          minTemp,
		Alpha:            alpha,
		Iterations:       iterations,
		SwapsPerMutation: swaps,
		name:             name,
	}
}

func (s *DefaultSolver) Meta() core.SolverMeta {
	return DefaultMeta
}

func (s *DefaultSolver) Type() string {
	return "Simulated Annealing"
}

func (s *DefaultSolver) Name() string {
	return s.name
}

func (s *DefaultSolver) Description() string {
	return fmt.Sprintf(
		"Optimization using thermodynamic annealing with Priority Weighting.\n"+
			"It evolves a vector of weights for each operation. The simulator picks the\n"+
			"best candidate from the ReadyList based on these priorities.\n\n"+
			"| %-18s | %-10s |\n"+
			"|:-------------------|-----------:|\n"+
			"| %-18s | %10.2f |\n"+
			"| %-18s | %10.4f |\n"+
			"| %-18s | %10.4f |\n"+
			"| %-18s | %10d |\n"+
			"| %-18s | %10d |",
		"Parameter", "Value",
		"Initial Temp", s.InitialTemp,
		"Min Temp", s.MinTemp,
		"Alpha (Cooling)", s.Alpha,
		"Iterations / T", s.Iterations,
		"Swaps Per Mutate", s.SwapsPerMutation,
	)
}

func (s *DefaultSolver) Solve(problem *core.Problem) core.SolveResult {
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

	currentRes := simulator.Simulate(currentWeights)
	bestRes := currentRes
	totalEvals := 1

	if s.Alpha <= 0 || s.Alpha >= 1 || s.MinTemp <= 0 || s.InitialTemp <= s.MinTemp || s.Iterations <= 0 {
		return core.SolveResult{
			Solution: bestRes.Solution,
			Telemetry: Telemetry{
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

	temp := s.InitialTemp
	stepIdx := 0
	for temp > s.MinTemp {
		stepIdx++
		stepAccepted := 0
		stepBestImproved := false

		for i := 0; i < s.Iterations; i++ {
			nextWeights := s.mutate(currentWeights)
			nextRes := simulator.Simulate(nextWeights)
			totalEvals++

			isImproving := nextRes.Cost < currentRes.Cost
			if s.shouldAccept(currentRes.Cost, nextRes.Cost, temp) {
				stepAccepted++
				acceptedTotal++
				if isImproving {
					improvingTotal++
				} else {
					worseningTotal++
				}
				currentWeights = nextWeights
				currentRes = nextRes
				if currentRes.Cost < bestRes.Cost {
					bestRes = currentRes
					stepBestImproved = true
				}
			} else {
				rejectedTotal++
			}
		}

		rawSteps = append(rawSteps, StepTelemetry{
			Step:                   stepIdx,
			Temperature:            temp,
			CurrentMakespanSeconds: currentRes.Cost,
			BestMakespanSeconds:    bestRes.Cost,
			AcceptanceRate:         float64(stepAccepted) / float64(s.Iterations),
		})
		improvedAtStep = append(improvedAtStep, stepBestImproved)

		temp *= s.Alpha
	}

	sampledSteps, downsampled := telemetry.Downsample(rawSteps, telemetry.DefaultMaxPoints, func(i int) bool {
		return improvedAtStep[i]
	})

	return core.SolveResult{
		Solution: bestRes.Solution,
		Telemetry: Telemetry{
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

func (s *DefaultSolver) mutate(weights []float64) []float64 {
	next := make([]float64, len(weights))
	copy(next, weights)

	swaps := s.SwapsPerMutation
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

func (s *DefaultSolver) shouldAccept(current, next, temp float64) bool {
	if next < current {
		return true
	}
	probability := math.Exp((current - next) / temp)
	return rand.Float64() < probability
}
