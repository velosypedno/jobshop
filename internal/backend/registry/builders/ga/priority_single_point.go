package ga

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/ga"
)

func All() []builders.Builder {
	return []builders.Builder{
		prioritySinglePointBuilder{},
	}
}

type prioritySinglePointParams struct {
	PopulationSize int
	Generations    int
	MutationRate   float64
	CrossoverRate  float64
	ElitismRatio   float64
}

type prioritySinglePointBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (prioritySinglePointBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  ga.PrioritySinglePointMeta,
		DisplayName: "Genetic Algorithm (Single-Point Crossover)",
		Description: "Evolves a population of operation priority weight vectors using tournament selection, single-point crossover, Gaussian mutation, and elitism.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:      builders.JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Genetic Algorithm Parameters",
			Description: "Controls population dynamics, evolutionary iterations, and genetic operator probabilities.",
			Properties: map[string]builders.PropertySchema{
				"population_size": {
					Type:        "integer",
					Title:       "Population Size",
					Description: "Number of candidate priority vectors maintained in each generation.",
					Default:     50,
					Minimum:     builders.FloatPtr(2),
				},
				"generations": {
					Type:        "integer",
					Title:       "Generations",
					Description: "Number of evolutionary generations to run.",
					Default:     100,
					Minimum:     builders.FloatPtr(1),
				},
				"mutation_rate": {
					Type:        "number",
					Title:       "Mutation Rate",
					Description: "Per-gene probability of applying Gaussian perturbation to an operation weight (0 to 1).",
					Default:     0.1,
					Minimum:     builders.FloatPtr(0),
					Maximum:     builders.FloatPtr(1),
				},
				"crossover_rate": {
					Type:        "number",
					Title:       "Crossover Rate",
					Description: "Probability of recombining two parent weight vectors via single-point crossover (0 to 1).",
					Default:     0.8,
					Minimum:     builders.FloatPtr(0),
					Maximum:     builders.FloatPtr(1),
				},
				"elitism_ratio": {
					Type:        "number",
					Title:       "Elitism Ratio",
					Description: "Fraction of top-performing individuals carried over unchanged to the next generation (0 to 1).",
					Default:     0.1,
					Minimum:     builders.FloatPtr(0),
					Maximum:     builders.FloatPtr(1),
				},
			},
			Required: []string{
				"population_size",
				"generations",
				"mutation_rate",
				"crossover_rate",
				"elitism_ratio",
			},
			AdditionalProperties: builders.BoolPtr(false),
		},
	}
}

func (prioritySinglePointBuilder) parseAndValidate(rawParams json.RawMessage) (prioritySinglePointParams, error) {
	obj, parseErr := builders.ParseParamObject(rawParams)
	if parseErr != nil {
		return prioritySinglePointParams{}, parseErr
	}

	var errs []builders.ParamValidationError
	allowed := map[string]struct{}{
		"population_size": {},
		"generations":     {},
		"mutation_rate":   {},
		"crossover_rate":  {},
		"elitism_ratio":   {},
	}
	builders.CheckUnknownFields(obj, allowed, &errs)

	popSize, okPop := builders.DecodeRequiredInt(obj, "population_size", &errs)
	generations, okGen := builders.DecodeRequiredInt(obj, "generations", &errs)
	mutRate, okMut := builders.DecodeRequiredFloat(obj, "mutation_rate", &errs)
	crossRate, okCross := builders.DecodeRequiredFloat(obj, "crossover_rate", &errs)
	elitism, okElit := builders.DecodeRequiredFloat(obj, "elitism_ratio", &errs)

	if okPop && popSize < 2 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "population_size",
			Code:    builders.ParamErrOutOfRange,
			Message: "population_size must be at least 2",
		})
	}
	if okGen && generations < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "generations",
			Code:    builders.ParamErrOutOfRange,
			Message: "generations must be at least 1",
		})
	}
	if okMut && (mutRate < 0 || mutRate > 1) {
		errs = append(errs, builders.ParamValidationError{
			Field:   "mutation_rate",
			Code:    builders.ParamErrOutOfRange,
			Message: "mutation_rate must be between 0 and 1",
		})
	}
	if okCross && (crossRate < 0 || crossRate > 1) {
		errs = append(errs, builders.ParamValidationError{
			Field:   "crossover_rate",
			Code:    builders.ParamErrOutOfRange,
			Message: "crossover_rate must be between 0 and 1",
		})
	}
	if okElit && (elitism < 0 || elitism > 1) {
		errs = append(errs, builders.ParamValidationError{
			Field:   "elitism_ratio",
			Code:    builders.ParamErrOutOfRange,
			Message: "elitism_ratio must be between 0 and 1",
		})
	}

	if len(errs) > 0 {
		return prioritySinglePointParams{}, &builders.SolverParamsError{Errors: errs}
	}

	return prioritySinglePointParams{
		PopulationSize: popSize,
		Generations:    generations,
		MutationRate:   mutRate,
		CrossoverRate:  crossRate,
		ElitismRatio:   elitism,
	}, nil
}

func (b prioritySinglePointBuilder) Validate(rawParams json.RawMessage) error {
	_, err := b.parseAndValidate(rawParams)
	return err
}

func (b prioritySinglePointBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := b.parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return ga.NewPrioritySinglePoint(p.PopulationSize, p.Generations, p.MutationRate, p.CrossoverRate, p.ElitismRatio, name), nil
}
