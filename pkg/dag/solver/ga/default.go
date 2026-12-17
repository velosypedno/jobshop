package ga

import (
	"fmt"
	"math/rand/v2"
	"sort"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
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
			"It evolves a population of weight vectors using selection, crossover,\n"+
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

type gaIndividual struct {
	weights []float64
	fitness float64
	result  *sim.SimulationResult
}

func (s *DefaultSolver) Solve(problem *core.Problem) core.Solution {
	simulator := sim.NewFactorySimulator(problem)
	n := simulator.TotalOperations()
	if n == 0 {
		return core.NewSolution()
	}
	if n == 1 {
		return simulator.Simulate([]float64{0}).Solution
	}

	popSize := s.PopulationSize
	if popSize <= 0 {
		popSize = 1
	}

	population := make([]*gaIndividual, popSize)
	for i := 0; i < popSize; i++ {
		weights := make([]float64, n)
		for j := 0; j < n; j++ {
			weights[j] = rand.Float64()
		}

		res := simulator.Simulate(weights)
		population[i] = &gaIndividual{
			weights: weights,
			result:  res,
			fitness: 1.0 / (res.Cost + 1.0),
		}
	}

	elitismCount := int(float64(popSize) * s.ElitismRatio)
	if elitismCount < 1 {
		elitismCount = 1
	}
	if elitismCount > popSize {
		elitismCount = popSize
	}

	for g := 0; g < s.Generations; g++ {
		sort.Slice(population, func(i, j int) bool {
			return population[i].fitness > population[j].fitness
		})

		newPopulation := make([]*gaIndividual, 0, popSize)
		newPopulation = append(newPopulation, population[:elitismCount]...)

		for len(newPopulation) < popSize {
			p1 := s.selectParent(population)
			p2 := s.selectParent(population)

			childWeights := s.crossover(p1, p2)
			s.mutate(childWeights)

			res := simulator.Simulate(childWeights)
			newPopulation = append(newPopulation, &gaIndividual{
				weights: childWeights,
				result:  res,
				fitness: 1.0 / (res.Cost + 1.0),
			})
		}

		population = newPopulation
	}

	sort.Slice(population, func(i, j int) bool {
		return population[i].fitness > population[j].fitness
	})

	return population[0].result.Solution
}

func (s *DefaultSolver) selectParent(population []*gaIndividual) *gaIndividual {
	const tournamentSize = 3
	var best *gaIndividual

	for i := 0; i < tournamentSize; i++ {
		contender := population[rand.IntN(len(population))]
		if best == nil || contender.fitness > best.fitness {
			best = contender
		}
	}
	return best
}

func (s *DefaultSolver) crossover(p1, p2 *gaIndividual) []float64 {
	n := len(p1.weights)
	childWeights := make([]float64, n)

	if rand.Float64() < s.CrossoverRate {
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

func (s *DefaultSolver) mutate(weights []float64) {
	for i := range weights {
		if rand.Float64() < s.MutationRate {
			weights[i] += rand.NormFloat64() * 0.1
			if weights[i] < 0 {
				weights[i] = 0
			}
			if weights[i] > 1 {
				weights[i] = 1
			}
		}
	}
}
