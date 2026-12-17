package random

import (
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
)

// PriorityBasedMeta is the immutable identity of PriorityBasedSolver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var PriorityBasedMeta = core.SolverMeta{
	Family:  core.SolverFamilyRandom,
	Subtype: "priority_based",
	Version: "2026.12.17.1",
}

type PriorityBasedSolver struct{}

func NewPriorityBased() *PriorityBasedSolver {
	return &PriorityBasedSolver{}
}

func (s *PriorityBasedSolver) Meta() core.SolverMeta {
	return PriorityBasedMeta
}

func (s *PriorityBasedSolver) Type() string {
	return "Random Solver (Priority-Based)"
}

func (s *PriorityBasedSolver) Name() string {
	return "Random Solver (Priority-Based)"
}

func (s *PriorityBasedSolver) Description() string {
	return "Assigns random priority weights to operations to generate a schedule."
}

func (s *PriorityBasedSolver) Solve(problem *core.Problem) core.Solution {
	simulator := sim.NewFactorySimulator(problem)
	n := simulator.TotalOperations()

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	return simulator.Simulate(currentWeights).Solution
}
