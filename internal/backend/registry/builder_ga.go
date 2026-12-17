package registry

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver"
)

type gaPrioritySinglePointParams struct {
	PopulationSize int
	Generations    int
	MutationRate   float64
	CrossoverRate  float64
	ElitismRatio   float64
}

type gaPrioritySinglePointBuilder struct{}

func newGAPrioritySinglePointBuilder() Builder {
	return gaPrioritySinglePointBuilder{}
}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (gaPrioritySinglePointBuilder) Info() BuilderInfo {
	return BuilderInfo{
		Family:      FamilyGeneticAlgorithm,
		Subtype:     "priority_single_point",
		Version:     "2026.12.17.1",
		DisplayName: "Genetic Algorithm (Single-Point Crossover)",
		Description: "Evolves a population of operation priority weight vectors using tournament selection, single-point crossover, Gaussian mutation, and elitism.",
		Deprecated:  false,
		ParamSchema: JSONSchema{
			Schema:      JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Genetic Algorithm Parameters",
			Description: "Controls population dynamics, evolutionary iterations, and genetic operator probabilities.",
			Properties: map[string]PropertySchema{
				"population_size": {
					Type:        "integer",
					Title:       "Population Size",
					Description: "Number of candidate priority vectors maintained in each generation.",
					Default:     50,
					Minimum:     floatPtr(2),
				},
				"generations": {
					Type:        "integer",
					Title:       "Generations",
					Description: "Number of evolutionary generations to run.",
					Default:     100,
					Minimum:     floatPtr(1),
				},
				"mutation_rate": {
					Type:        "number",
					Title:       "Mutation Rate",
					Description: "Per-gene probability of applying Gaussian perturbation to an operation weight (0 to 1).",
					Default:     0.1,
					Minimum:     floatPtr(0),
					Maximum:     floatPtr(1),
				},
				"crossover_rate": {
					Type:        "number",
					Title:       "Crossover Rate",
					Description: "Probability of recombining two parent weight vectors via single-point crossover (0 to 1).",
					Default:     0.8,
					Minimum:     floatPtr(0),
					Maximum:     floatPtr(1),
				},
				"elitism_ratio": {
					Type:        "number",
					Title:       "Elitism Ratio",
					Description: "Fraction of top-performing individuals carried over unchanged to the next generation (0 to 1).",
					Default:     0.1,
					Minimum:     floatPtr(0),
					Maximum:     floatPtr(1),
				},
			},
			Required: []string{
				"population_size",
				"generations",
				"mutation_rate",
				"crossover_rate",
				"elitism_ratio",
			},
			AdditionalProperties: boolPtr(false),
		},
	}
}

func (gaPrioritySinglePointBuilder) parseAndValidate(rawParams json.RawMessage) (gaPrioritySinglePointParams, error) {
	obj, parseErr := parseParamObject(rawParams)
	if parseErr != nil {
		return gaPrioritySinglePointParams{}, parseErr
	}

	var errs []ParamValidationError
	allowed := map[string]struct{}{
		"population_size": {},
		"generations":     {},
		"mutation_rate":   {},
		"crossover_rate":  {},
		"elitism_ratio":   {},
	}
	checkUnknownFields(obj, allowed, &errs)

	popSize, okPop := decodeRequiredInt(obj, "population_size", &errs)
	generations, okGen := decodeRequiredInt(obj, "generations", &errs)
	mutRate, okMut := decodeRequiredFloat(obj, "mutation_rate", &errs)
	crossRate, okCross := decodeRequiredFloat(obj, "crossover_rate", &errs)
	elitism, okElit := decodeRequiredFloat(obj, "elitism_ratio", &errs)

	if okPop && popSize < 2 {
		errs = append(errs, ParamValidationError{
			Field:   "population_size",
			Code:    ParamErrOutOfRange,
			Message: "population_size must be at least 2",
		})
	}
	if okGen && generations < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "generations",
			Code:    ParamErrOutOfRange,
			Message: "generations must be at least 1",
		})
	}
	if okMut && (mutRate < 0 || mutRate > 1) {
		errs = append(errs, ParamValidationError{
			Field:   "mutation_rate",
			Code:    ParamErrOutOfRange,
			Message: "mutation_rate must be between 0 and 1",
		})
	}
	if okCross && (crossRate < 0 || crossRate > 1) {
		errs = append(errs, ParamValidationError{
			Field:   "crossover_rate",
			Code:    ParamErrOutOfRange,
			Message: "crossover_rate must be between 0 and 1",
		})
	}
	if okElit && (elitism < 0 || elitism > 1) {
		errs = append(errs, ParamValidationError{
			Field:   "elitism_ratio",
			Code:    ParamErrOutOfRange,
			Message: "elitism_ratio must be between 0 and 1",
		})
	}

	if len(errs) > 0 {
		return gaPrioritySinglePointParams{}, &SolverParamsError{Errors: errs}
	}

	return gaPrioritySinglePointParams{
		PopulationSize: popSize,
		Generations:    generations,
		MutationRate:   mutRate,
		CrossoverRate:  crossRate,
		ElitismRatio:   elitism,
	}, nil
}

func (b gaPrioritySinglePointBuilder) Validate(rawParams json.RawMessage) error {
	_, err := b.parseAndValidate(rawParams)
	return err
}

func (b gaPrioritySinglePointBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := b.parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return solver.NewGA(p.PopulationSize, p.Generations, p.MutationRate, p.CrossoverRate, p.ElitismRatio, name), nil
}
