package tabu

import (
	"fmt"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
)

// PrioritySwapMeta is the immutable identity of PrioritySwapSolver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var PrioritySwapMeta = core.SolverMeta{
	Family:  core.SolverFamilyTabuSearch,
	Subtype: "priority_swap",
	Version: "2026.12.17.1",
}

type PrioritySwapSolver struct {
	TabuSize       int
	MaxIterations  int
	NeighborsCount int
	name           string
}

func NewPrioritySwap(tabuSize, maxIter, neighbors int, name string) *PrioritySwapSolver {
	return &PrioritySwapSolver{
		TabuSize:       tabuSize,
		MaxIterations:  maxIter,
		NeighborsCount: neighbors,
		name:           name,
	}
}

func (s *PrioritySwapSolver) Meta() core.SolverMeta {
	return PrioritySwapMeta
}

func (s *PrioritySwapSolver) Type() string {
	return "Tabu Search (Priority-Based)"
}

func (s *PrioritySwapSolver) Name() string {
	return s.name
}

func (s *PrioritySwapSolver) Description() string {
	return fmt.Sprintf(
		"Optimization using Tabu Search with short-term memory.\n"+
			"It prevents the algorithm from returning to recently visited states.\n\n"+
			"| %-18s | %-10s |\n"+
			"|:-------------------|-----------:|\n"+
			"| %-18s | %10d |\n"+
			"| %-18s | %10d |\n"+
			"| %-18s | %10d |",
		"Parameter", "Value",
		"Tabu List Size", s.TabuSize,
		"Max Iterations", s.MaxIterations,
		"Neighbors/Step", s.NeighborsCount,
	)
}

type tabuMove struct {
	i, j int
}

func normalizeTabuMove(i, j int) tabuMove {
	if i > j {
		i, j = j, i
	}
	return tabuMove{i: i, j: j}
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

	tabuList := make(map[tabuMove]int)

	for iter := 0; iter < s.MaxIterations; iter++ {
		var bestNeighborRes *sim.SimulationResult
		var bestNeighborWeights []float64
		var chosenMove tabuMove

		for k := 0; k < s.NeighborsCount; k++ {
			i := rand.IntN(n)
			j := rand.IntN(n - 1)
			if j >= i {
				j++
			}
			m := normalizeTabuMove(i, j)

			candidateWeights := make([]float64, n)
			copy(candidateWeights, currentWeights)
			candidateWeights[i], candidateWeights[j] = candidateWeights[j], candidateWeights[i]

			res := simulator.Simulate(candidateWeights)

			isTabu := tabuList[m] > iter
			if !isTabu || res.Cost < bestRes.Cost {
				if bestNeighborRes == nil || res.Cost < bestNeighborRes.Cost {
					bestNeighborRes = res
					bestNeighborWeights = candidateWeights
					chosenMove = m
				}
			}
		}

		if bestNeighborRes != nil {
			currentWeights = bestNeighborWeights
			currentRes = bestNeighborRes
			tabuList[chosenMove] = iter + s.TabuSize

			if currentRes.Cost < bestRes.Cost {
				bestRes = currentRes
			}
		}
	}

	return bestRes.Solution
}
