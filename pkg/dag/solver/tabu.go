package solver

import (
	"fmt"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type TabuSolver struct {
	TabuSize       int
	MaxIterations  int
	NeighborsCount int
	name           string
}

func NewTabu(tabuSize, maxIter, neighbors int, name string) *TabuSolver {
	return &TabuSolver{
		TabuSize:       tabuSize,
		MaxIterations:  maxIter,
		NeighborsCount: neighbors,
		name:           name,
	}
}

func (s *TabuSolver) Type() string {
	return "Tabu Search (Priority-Based)"
}

func (s *TabuSolver) Name() string {
	return s.name
}

func (s *TabuSolver) Description() string {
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

func (s *TabuSolver) Solve(problem *core.Problem) core.Solution {
	sim := newFactorySimulator(problem)
	n := sim.totalOperations()
	if n == 0 {
		return core.NewSolution()
	}
	if n == 1 {
		return sim.simulate([]float64{0}).solution
	}

	currentWeights := make([]float64, n)
	for i := range currentWeights {
		currentWeights[i] = rand.Float64()
	}

	currentRes := sim.simulate(currentWeights)
	bestRes := currentRes

	tabuList := make(map[tabuMove]int)

	for iter := 0; iter < s.MaxIterations; iter++ {
		var bestNeighborRes *simulationResult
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

			res := sim.simulate(candidateWeights)

			isTabu := tabuList[m] > iter
			if !isTabu || res.cost < bestRes.cost {
				if bestNeighborRes == nil || res.cost < bestNeighborRes.cost {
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

			if currentRes.cost < bestRes.cost {
				bestRes = currentRes
			}
		}
	}

	return bestRes.solution
}
