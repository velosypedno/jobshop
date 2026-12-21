package random

import (
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
)

// DefaultMeta is the immutable identity of the default Random solver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var DefaultMeta = core.SolverMeta{
	Family:  core.SolverFamilyRandom,
	Subtype: "default",
	Version: "2026.12.17.1",
}

type DefaultSolver struct{}

func NewDefault() *DefaultSolver {
	return &DefaultSolver{}
}

func (s *DefaultSolver) Meta() core.SolverMeta {
	return DefaultMeta
}

func (s *DefaultSolver) Type() string {
	return "Random Solver"
}

func (s *DefaultSolver) Name() string {
	return "Random Solver"
}

func (s *DefaultSolver) Description() string {
	return "Assigns random priority weights to operations to generate a schedule."
}

func (s *DefaultSolver) Solve(problem *core.Problem) core.SolveResult {
	simulator := sim.NewFactorySimulator(problem)
	n := simulator.TotalOperations()

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	return core.SolveResult{
		Solution:  simulator.Simulate(currentWeights).Solution,
		Telemetry: nil,
	}
}
