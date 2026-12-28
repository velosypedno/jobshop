package annealing

import (
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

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

func (s *DefaultSolver) Name() string {
	return s.name
}

func (s *DefaultSolver) Solve(problem *core.Problem) core.SolveResult {
	swaps := s.SwapsPerMutation
	return runAnnealing(problem, annealingConfig{
		meta:        DefaultMeta,
		initialTemp: s.InitialTemp,
		minTemp:     s.MinTemp,
		alpha:       s.Alpha,
		iterations:  s.Iterations,
		swapsFn: func(_ float64) int {
			return swaps
		},
	})
}
