package annealing

import (
	"fmt"
	"math"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
)

// PrioritySwapMeta is the immutable identity of PrioritySwapSolver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var PrioritySwapMeta = core.SolverMeta{
	Family:  core.SolverFamilySimulatedAnnealing,
	Subtype: "priority_swap",
	Version: "2026.12.17.1",
}

type PrioritySwapSolver struct {
	InitialTemp      float64
	MinTemp          float64
	Alpha            float64
	Iterations       int
	SwapsPerMutation int
	name             string
}

func NewPrioritySwap(initialTemp, minTemp, alpha float64, iterations, swaps int, name string) *PrioritySwapSolver {
	return &PrioritySwapSolver{
		InitialTemp:      initialTemp,
		MinTemp:          minTemp,
		Alpha:            alpha,
		Iterations:       iterations,
		SwapsPerMutation: swaps,
		name:             name,
	}
}

func (s *PrioritySwapSolver) Meta() core.SolverMeta {
	return PrioritySwapMeta
}

func (s *PrioritySwapSolver) Type() string {
	return "Simulated Annealing (Priority-Based)"
}

func (s *PrioritySwapSolver) Name() string {
	return s.name
}

func (s *PrioritySwapSolver) Description() string {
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

func (s *PrioritySwapSolver) Solve(problem *core.Problem) core.Solution {
	simulator := sim.NewFactorySimulator(problem)
	n := simulator.TotalOperations()
	if n == 0 {
		return core.NewSolution()
	}
	if n == 1 {
		return simulator.Simulate([]float64{0}).Solution
	}

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	currentRes := simulator.Simulate(currentWeights)
	bestRes := currentRes

	if s.Alpha <= 0 || s.Alpha >= 1 || s.MinTemp <= 0 || s.InitialTemp <= s.MinTemp || s.Iterations <= 0 {
		return bestRes.Solution
	}

	temp := s.InitialTemp
	for temp > s.MinTemp {
		for i := 0; i < s.Iterations; i++ {
			nextWeights := s.mutate(currentWeights)
			nextRes := simulator.Simulate(nextWeights)

			if s.shouldAccept(currentRes.Cost, nextRes.Cost, temp) {
				currentWeights = nextWeights
				currentRes = nextRes
				if currentRes.Cost < bestRes.Cost {
					bestRes = currentRes
				}
			}
		}
		temp *= s.Alpha
	}

	return bestRes.Solution
}

func (s *PrioritySwapSolver) mutate(weights []float64) []float64 {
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

func (s *PrioritySwapSolver) shouldAccept(current, next, temp float64) bool {
	if next < current {
		return true
	}
	probability := math.Exp((current - next) / temp)
	return rand.Float64() < probability
}
