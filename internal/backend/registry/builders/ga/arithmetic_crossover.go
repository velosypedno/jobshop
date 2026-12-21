package ga

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/ga"
)

type arithmeticCrossoverBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (arithmeticCrossoverBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  ga.ArithmeticCrossoverMeta,
		DisplayName: "Genetic Algorithm (Arithmetic Crossover)",
		Description: "Evolves a population of operation priority weight vectors using tournament selection, gene-wise arithmetic mean crossover ((p1[i] + p2[i]) / 2), Gaussian mutation, and elitism.",
		Deprecated:  false,
		ParamSchema: commonGAParamSchema("Probability of recombining two parent weight vectors via gene-wise arithmetic mean crossover (0 to 1)."),
	}
}

func (arithmeticCrossoverBuilder) Validate(rawParams json.RawMessage) error {
	_, err := parseAndValidateGAParams(rawParams)
	return err
}

func (arithmeticCrossoverBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := parseAndValidateGAParams(rawParams)
	if err != nil {
		return nil, err
	}
	return ga.NewArithmeticCrossover(p.PopulationSize, p.Generations, p.MutationRate, p.CrossoverRate, p.ElitismRatio, name), nil
}
