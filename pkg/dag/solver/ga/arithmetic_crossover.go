package ga

import (
	"fmt"
	"math/rand/v2"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

// ArithmeticCrossoverMeta is the immutable identity of the GA solver using gene-wise arithmetic mean crossover.
// IMMUTABILITY RULE: Never change Family, Subtype, or Version once published.
var ArithmeticCrossoverMeta = core.SolverMeta{
	Family:  core.SolverFamilyGeneticAlgorithm,
	Subtype: "arithmetic_crossover",
	Version: "2026.12.21.1",
}

type ArithmeticCrossoverSolver struct {
	PopulationSize int
	Generations    int
	MutationRate   float64
	CrossoverRate  float64
	ElitismRatio   float64
	name           string
}

func NewArithmeticCrossover(popSize, generations int, mutationRate, crossoverRate, elitism float64, name string) *ArithmeticCrossoverSolver {
	return &ArithmeticCrossoverSolver{
		PopulationSize: popSize,
		Generations:    generations,
		MutationRate:   mutationRate,
		CrossoverRate:  crossoverRate,
		ElitismRatio:   elitism,
		name:           name,
	}
}

func (s *ArithmeticCrossoverSolver) Meta() core.SolverMeta {
	return ArithmeticCrossoverMeta
}

func (s *ArithmeticCrossoverSolver) Type() string {
	return "Genetic Algorithm (Arithmetic Crossover)"
}

func (s *ArithmeticCrossoverSolver) Name() string {
	return s.name
}

func (s *ArithmeticCrossoverSolver) Description() string {
	return fmt.Sprintf(
		"Optimization using Evolutionary Computing with Priority Weighting and Arithmetic Mean Crossover.\n"+
			"Each child gene is computed as the arithmetic mean of the corresponding parent weights.\n\n"+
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

func (s *ArithmeticCrossoverSolver) Solve(problem *core.Problem) core.SolveResult {
	return runEvolution(problem, evolutionConfig{
		meta:           ArithmeticCrossoverMeta,
		populationSize: s.PopulationSize,
		generations:    s.Generations,
		mutationRate:   s.MutationRate,
		crossoverRate:  s.CrossoverRate,
		elitismRatio:   s.ElitismRatio,
		crossoverFn:    arithmeticMeanCrossover,
	})
}

func arithmeticMeanCrossover(p1, p2 *gaIndividual, crossoverRate float64) []float64 {
	n := len(p1.weights)
	childWeights := make([]float64, n)

	if rand.Float64() < crossoverRate {
		for i := 0; i < n; i++ {
			childWeights[i] = (p1.weights[i] + p2.weights[i]) / 2.0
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
