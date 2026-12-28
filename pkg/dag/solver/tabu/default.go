package tabu

import (
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/telemetry"
)

type IterationTelemetry struct {
	Iteration              int
	CurrentMakespanSeconds float64
	BestMakespanSeconds    float64
	ActiveTabuCount        int
	AspirationUsed         bool
}

type Telemetry struct {
	TotalIterations     int
	TotalEvaluations    int
	AspirationOverrides int
	TabuBlockedMoves    int
	Downsampled         bool
	Iterations          []IterationTelemetry
}

var _ core.Telemetry = Telemetry{}

func (Telemetry) TelemetryMeta() core.SolverMeta {
	return DefaultMeta
}

// DefaultMeta is the immutable identity of the default Tabu Search solver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var DefaultMeta = core.SolverMeta{
	Family:  core.SolverFamilyTabuSearch,
	Subtype: "default",
	Version: "2026.12.17.1",
}

type DefaultSolver struct {
	TabuSize       int
	MaxIterations  int
	NeighborsCount int
	name           string
}

func NewDefault(tabuSize, maxIter, neighbors int, name string) *DefaultSolver {
	return &DefaultSolver{
		TabuSize:       tabuSize,
		MaxIterations:  maxIter,
		NeighborsCount: neighbors,
		name:           name,
	}
}

func (s *DefaultSolver) Meta() core.SolverMeta {
	return DefaultMeta
}

func (s *DefaultSolver) Name() string {
	return s.name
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
				TotalIterations:  0,
				TotalEvaluations: 1,
				Iterations:       []IterationTelemetry{},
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

	tabuList := make(map[tabuMove]int)
	aspirationOverrides := 0
	tabuBlockedMoves := 0
	rawIters := make([]IterationTelemetry, 0, s.MaxIterations)
	improvedAtIter := make([]bool, 0, s.MaxIterations)

	for iter := 0; iter < s.MaxIterations; iter++ {
		hasBestNeighbor := false
		var bestNeighborEval sim.EvaluationResult
		var bestNeighborWeights []float64
		var chosenMove tabuMove
		chosenWasAspiration := false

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

			eval := simulator.Evaluate(candidateWeights)
			totalEvals++

			isTabu := tabuList[m] > iter
			if isTabu && eval.Cost >= bestEval.Cost {
				tabuBlockedMoves++
				continue
			}

			if !hasBestNeighbor || eval.Cost < bestNeighborEval.Cost {
				hasBestNeighbor = true
				bestNeighborEval = eval
				bestNeighborWeights = candidateWeights
				chosenMove = m
				chosenWasAspiration = isTabu
			}
		}

		iterImproved := false
		if hasBestNeighbor {
			currentWeights = bestNeighborWeights
			currentEval = bestNeighborEval
			tabuList[chosenMove] = iter + s.TabuSize
			if chosenWasAspiration {
				aspirationOverrides++
			}
			if currentEval.Cost < bestEval.Cost {
				bestWeights = currentWeights
				bestEval = currentEval
				iterImproved = true
			}
		}

		activeTabu := 0
		for _, expireIter := range tabuList {
			if expireIter > iter {
				activeTabu++
			}
		}

		rawIters = append(rawIters, IterationTelemetry{
			Iteration:              iter + 1,
			CurrentMakespanSeconds: currentEval.Cost,
			BestMakespanSeconds:    bestEval.Cost,
			ActiveTabuCount:        activeTabu,
			AspirationUsed:         chosenWasAspiration,
		})
		improvedAtIter = append(improvedAtIter, iterImproved)
	}

	sampledIters, downsampled := telemetry.Downsample(rawIters, telemetry.DefaultMaxPoints, func(i int) bool {
		return improvedAtIter[i]
	})

	bestRes := simulator.Simulate(bestWeights)

	return core.SolveResult{
		Solution: bestRes.Solution,
		Telemetry: Telemetry{
			TotalIterations:     len(rawIters),
			TotalEvaluations:    totalEvals,
			AspirationOverrides: aspirationOverrides,
			TabuBlockedMoves:    tabuBlockedMoves,
			Downsampled:         downsampled,
			Iterations:          sampledIters,
		},
	}
}
