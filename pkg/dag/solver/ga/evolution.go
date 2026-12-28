package ga

import (
	"math/rand/v2"
	"sort"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/sim"
	"github.com/velosypedno/jobshop/pkg/dag/solver/internal/telemetry"
)

type GenerationTelemetry struct {
	Generation                int
	BestMakespanSeconds       float64
	MeanMakespanSeconds       float64
	WorstMakespanSeconds      float64
	GlobalBestMakespanSeconds float64
}

type Telemetry struct {
	meta             core.SolverMeta
	TotalGenerations int
	TotalEvaluations int
	Downsampled      bool
	Generations      []GenerationTelemetry
}

func NewTelemetry(
	meta core.SolverMeta,
	totalGenerations int,
	totalEvaluations int,
	downsampled bool,
	generations []GenerationTelemetry,
) Telemetry {
	return Telemetry{
		meta:             meta,
		TotalGenerations: totalGenerations,
		TotalEvaluations: totalEvaluations,
		Downsampled:      downsampled,
		Generations:      generations,
	}
}

func (t Telemetry) TelemetryMeta() core.SolverMeta {
	if t.meta.Family == "" {
		return DefaultMeta
	}
	return t.meta
}

var _ core.Telemetry = Telemetry{}

type gaIndividual struct {
	weights []float64
	fitness float64
	eval    sim.EvaluationResult
}

type evolutionConfig struct {
	meta           core.SolverMeta
	populationSize int
	generations    int
	mutationRate   float64
	crossoverRate  float64
	elitismRatio   float64
	crossoverFn    func(p1, p2 *gaIndividual, crossoverRate float64) []float64
}

func runEvolution(problem *core.Problem, cfg evolutionConfig) core.SolveResult {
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
				meta:             cfg.meta,
				TotalGenerations: 0,
				TotalEvaluations: 1,
				Generations:      []GenerationTelemetry{},
			},
		}
	}

	popSize := cfg.populationSize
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

		eval := simulator.Evaluate(weights)
		totalEvals++
		population[i] = &gaIndividual{
			weights: weights,
			eval:    eval,
			fitness: 1.0 / (eval.Cost + 1.0),
		}
	}

	elitismCount := int(float64(popSize) * cfg.elitismRatio)
	if elitismCount < 1 {
		elitismCount = 1
	}
	if elitismCount > popSize {
		elitismCount = popSize
	}

	rawGens := make([]GenerationTelemetry, 0, cfg.generations+1)
	improvedAtGen := make([]bool, 0, cfg.generations+1)
	globalBest := -1.0

	recordGeneration := func(genIdx int, pop []*gaIndividual) {
		best := pop[0].eval.Cost
		worst := pop[0].eval.Cost
		sum := 0.0
		for _, ind := range pop {
			c := ind.eval.Cost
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

	for g := 0; g < cfg.generations; g++ {
		sort.Slice(population, func(i, j int) bool {
			return population[i].fitness > population[j].fitness
		})

		newPopulation := make([]*gaIndividual, 0, popSize)
		newPopulation = append(newPopulation, population[:elitismCount]...)

		for len(newPopulation) < popSize {
			p1 := selectParentTournament(population)
			p2 := selectParentTournament(population)

			childWeights := cfg.crossoverFn(p1, p2, cfg.crossoverRate)
			mutateGaussian(childWeights, cfg.mutationRate)

			eval := simulator.Evaluate(childWeights)
			totalEvals++
			newPopulation = append(newPopulation, &gaIndividual{
				weights: childWeights,
				eval:    eval,
				fitness: 1.0 / (eval.Cost + 1.0),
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

	bestRes := simulator.Simulate(population[0].weights)

	return core.SolveResult{
		Solution: bestRes.Solution,
		Telemetry: Telemetry{
			meta:             cfg.meta,
			TotalGenerations: cfg.generations,
			TotalEvaluations: totalEvals,
			Downsampled:      downsampled,
			Generations:      sampledGens,
		},
	}
}

func selectParentTournament(population []*gaIndividual) *gaIndividual {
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

func mutateGaussian(weights []float64, mutationRate float64) {
	for i := range weights {
		if rand.Float64() < mutationRate {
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
