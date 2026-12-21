package ga

import (
	"fmt"
	"math/rand/v2"
	"sort"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/telemetry"
)

// GenerationTelemetry captures population statistics for one GA generation.
type GenerationTelemetry struct {
	Generation                int     `json:"generation"`
	BestMakespanSeconds       float64 `json:"best_makespan_seconds"`
	MeanMakespanSeconds       float64 `json:"mean_makespan_seconds"`
	WorstMakespanSeconds      float64 `json:"worst_makespan_seconds"`
	GlobalBestMakespanSeconds float64 `json:"global_best_makespan_seconds"`
}

// Telemetry is the structured convergence report for genetic_algorithm/default/2026.12.17.1.
type Telemetry struct {
	TotalGenerations int                   `json:"total_generations"`
	TotalEvaluations int                   `json:"total_evaluations"`
	Downsampled      bool                  `json:"downsampled"`
	Generations      []GenerationTelemetry `json:"generations"`
}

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
				TotalGenerations: 0,
				TotalEvaluations: 1,
				Generations:      []GenerationTelemetry{},
			},
		}
	}

	popSize := s.PopulationSize
	if popSize <= 0 {
		popSize = 1
	}

	totalEvals := 0
	population := make([]*gaIndividual, popSize)
	for i := 0; i < popSize; i++ {
		weights := make([]float64, n)
		for j := 0; j < n; j++ {
			weights[j] = rand.Float64()
		}

		res := simulator.Simulate(weights)
		totalEvals++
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

	rawGens := make([]GenerationTelemetry, 0, s.Generations+1)
	improvedAtGen := make([]bool, 0, s.Generations+1)
	globalBest := -1.0

	recordGeneration := func(genIdx int, pop []*gaIndividual) {
		best := pop[0].result.Cost
		worst := pop[0].result.Cost
		sum := 0.0
		for _, ind := range pop {
			c := ind.result.Cost
			if c < best {
				best = c
			}
			if c > worst {
				worst = c
			}
			sum += c
		}
		improved := false
		if globalBest < 0 || best < globalBest {
			globalBest = best
			improved = true
		}
		rawGens = append(rawGens, GenerationTelemetry{
			Generation:                genIdx,
			BestMakespanSeconds:       best,
			MeanMakespanSeconds:       sum / float64(len(pop)),
			WorstMakespanSeconds:      worst,
			GlobalBestMakespanSeconds: globalBest,
		})
		improvedAtGen = append(improvedAtGen, improved)
	}

	recordGeneration(0, population)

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
			totalEvals++
			newPopulation = append(newPopulation, &gaIndividual{
				weights: childWeights,
				result:  res,
				fitness: 1.0 / (res.Cost + 1.0),
			})
		}

		population = newPopulation
		recordGeneration(g+1, population)
	}

	sort.Slice(population, func(i, j int) bool {
		return population[i].fitness > population[j].fitness
	})

	sampledGens, downsampled := telemetry.Downsample(rawGens, telemetry.DefaultMaxPoints, func(i int) bool {
		return improvedAtGen[i]
	})

	return core.SolveResult{
		Solution: population[0].result.Solution,
		Telemetry: Telemetry{
			TotalGenerations: s.Generations,
			TotalEvaluations: totalEvals,
			Downsampled:      downsampled,
			Generations:      sampledGens,
		},
	}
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
