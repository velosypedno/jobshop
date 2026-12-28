package annealing

import (
	"math"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

// AdaptiveSwapsMeta is the immutable identity of the Simulated Annealing solver
// whose swaps per mutation decay proportionally with temperature down to 1.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var AdaptiveSwapsMeta = core.SolverMeta{
	Family:  core.SolverFamilySimulatedAnnealing,
	Subtype: "adaptive_swaps",
	Version: "2026.12.28.1",
}

type AdaptiveSwapsSolver struct {
	InitialTemp      float64
	MinTemp          float64
	Alpha            float64
	Iterations       int
	SwapsPerMutation int
	name             string
}

func NewAdaptiveSwaps(initialTemp, minTemp, alpha float64, iterations, swaps int, name string) *AdaptiveSwapsSolver {
	return &AdaptiveSwapsSolver{
		InitialTemp:      initialTemp,
		MinTemp:          minTemp,
		Alpha:            alpha,
		Iterations:       iterations,
		SwapsPerMutation: swaps,
		name:             name,
	}
}

func (s *AdaptiveSwapsSolver) Meta() core.SolverMeta {
	return AdaptiveSwapsMeta
}

func (s *AdaptiveSwapsSolver) Name() string {
	return s.name
}

func (s *AdaptiveSwapsSolver) Solve(problem *core.Problem) core.SolveResult {
	return runAnnealing(problem, annealingConfig{
		meta:        AdaptiveSwapsMeta,
		initialTemp: s.InitialTemp,
		minTemp:     s.MinTemp,
		alpha:       s.Alpha,
		iterations:  s.Iterations,
		swapsFn: func(temp float64) int {
			return adaptiveSwapsForTemp(temp, s.InitialTemp, s.MinTemp, s.SwapsPerMutation)
		},
	})
}

func adaptiveSwapsForTemp(temp, initialTemp, minTemp float64, maxSwaps int) int {
	if maxSwaps <= 1 || initialTemp <= minTemp {
		return 1
	}
	ratio := (temp - minTemp) / (initialTemp - minTemp)
	if ratio <= 0 {
		return 1
	}
	if ratio >= 1 {
		return maxSwaps
	}
	swaps := 1 + int(math.Round(float64(maxSwaps-1)*ratio))
	if swaps < 1 {
		return 1
	}
	return swaps
}
