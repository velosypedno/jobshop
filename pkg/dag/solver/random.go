package solver

import (
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type RandomSolver struct{}

func NewRandom() *RandomSolver {
	return &RandomSolver{}
}

func (s *RandomSolver) Type() string {
	return "Random Solver (Priority-Based)"
}

func (s *RandomSolver) Name() string {
	return "Random Solver (Priority-Based)"
}

func (s *RandomSolver) Description() string {
	return "Assigns random priority weights to operations to generate a schedule."
}

func (s *RandomSolver) Solve(problem *core.Problem) core.Solution {
	sim := newFactorySimulator(problem)
	n := sim.totalOperations()

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	return sim.simulate(currentWeights).solution
}
