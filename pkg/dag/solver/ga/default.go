package ga

import (
	"fmt"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

// DefaultMeta is the immutable identity of the default Genetic Algorithm solver.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var DefaultMeta = core.SolverMeta{
	Family:  core.SolverFamilyGeneticAlgorithm,
	Subtype: "default",
	Version: "2026.12.17.1",
}

type DefaultSolver struct {
	PopulationSize int
	Generations    int
	MutationRate   float64
	CrossoverRate  float64
	ElitismRatio   float64
	name           string
}

func NewDefault(popSize, generations int, mutationRate, crossoverRate, elitism float64, name string) *DefaultSolver {
	return &DefaultSolver{
		PopulationSize: popSize,
		Generations:    generations,
		MutationRate:   mutationRate,
		CrossoverRate:  crossoverRate,
		ElitismRatio:   elitism,
		name:           name,
	}
}

func (s *DefaultSolver) Meta() core.SolverMeta {
	return DefaultMeta
}

func (s *DefaultSolver) Type() string {
	return "Genetic Algorithm"
}

func (s *DefaultSolver) Name() string {
	return s.name
}

func (s *DefaultSolver) Description() string {
	return fmt.Sprintf(
		"Optimization using Evolutionary Computing with Priority Weighting.\n"+
			"It evolves a population of weight vectors using selection, one-point crossover,\n"+
			"and mutation to find the most efficient production sequence.\n\n"+
			"| %-18s | %-10s |\n"+
			"|:-------------------|-----------:|\n"+
			"| %-18s | %10d |\n"+
			"| %-18s | %10d |\n"+
			"| %-18s | %10.2f |\n"+
			"| %-18s | %10.2f |\n"+
			"| %-18s | %10.2f |",
		"Parameter", "Value",
		"Population Size", s.PopulationSize,
		"Generations", s.Generations,
		"Mutation Rate", s.MutationRate,
		"Crossover Rate", s.CrossoverRate,
		"Elitism Ratio", s.ElitismRatio,
	)
}

func (s *DefaultSolver) Solve(problem *core.Problem) core.SolveResult {
	return runEvolution(problem, evolutionConfig{
		meta:           DefaultMeta,
		populationSize: s.PopulationSize,
		generations:    s.Generations,
		mutationRate:   s.MutationRate,
		crossoverRate:  s.CrossoverRate,
		elitismRatio:   s.ElitismRatio,
		crossoverFn:    onePointCrossover,
	})
}

func onePointCrossover(p1, p2 *gaIndividual, crossoverRate float64) []float64 {
	n := len(p1.weights)
	childWeights := make([]float64, n)

	if rand.Float64() < crossoverRate {
		pivot := rand.IntN(n)
		for i := 0; i < n; i++ {
			if i < pivot {
				childWeights[i] = p1.weights[i]
			} else {
				childWeights[i] = p2.weights[i]
			}
		}
	} else {
		if p1.fitness > p2.fitness {
			copy(childWeights, p1.weights)
		} else {
			copy(childWeights, p2.weights)
		}
	}

	return childWeights
}
