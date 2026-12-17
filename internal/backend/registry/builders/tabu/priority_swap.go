package tabu

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/tabu"
)

func All() []builders.Builder {
	return []builders.Builder{
		prioritySwapBuilder{},
	}
}

type prioritySwapParams struct {
	TabuSize       int
	MaxIterations  int
	NeighborsCount int
}

type prioritySwapBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (prioritySwapBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  tabu.PrioritySwapMeta,
		DisplayName: "Tabu Search (Priority Swap)",
		Description: "Explores operation priority weight permutations using short-term tabu memory over pairwise swaps with aspiration criteria.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:      builders.JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Tabu Search Parameters",
			Description: "Controls tabu tenure, iteration budget, and neighborhood sample size per step.",
			Properties: map[string]builders.PropertySchema{
				"tabu_size": {
					Type:        "integer",
					Title:       "Tabu List Size (Tenure)",
					Description: "Number of iterations a swap move remains forbidden in the tabu list.",
					Default:     15,
					Minimum:     builders.FloatPtr(1),
				},
				"max_iterations": {
					Type:        "integer",
					Title:       "Max Iterations",
					Description: "Total number of search steps to execute.",
					Default:     500,
					Minimum:     builders.FloatPtr(1),
				},
				"neighbors_count": {
					Type:        "integer",
					Title:       "Neighbors per Step",
					Description: "Number of candidate swap neighbors evaluated on each iteration.",
					Default:     20,
					Minimum:     builders.FloatPtr(1),
				},
			},
			Required: []string{
				"tabu_size",
				"max_iterations",
				"neighbors_count",
			},
			AdditionalProperties: builders.BoolPtr(false),
		},
	}
}

func (prioritySwapBuilder) parseAndValidate(rawParams json.RawMessage) (prioritySwapParams, error) {
	obj, parseErr := builders.ParseParamObject(rawParams)
	if parseErr != nil {
		return prioritySwapParams{}, parseErr
	}

	var errs []builders.ParamValidationError
	allowed := map[string]struct{}{
		"tabu_size":       {},
		"max_iterations":  {},
		"neighbors_count": {},
	}
	builders.CheckUnknownFields(obj, allowed, &errs)

	tabuSize, okTabu := builders.DecodeRequiredInt(obj, "tabu_size", &errs)
	maxIter, okIter := builders.DecodeRequiredInt(obj, "max_iterations", &errs)
	neighbors, okNeighbors := builders.DecodeRequiredInt(obj, "neighbors_count", &errs)

	if okTabu && tabuSize < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "tabu_size",
			Code:    builders.ParamErrOutOfRange,
			Message: "tabu_size must be at least 1",
		})
	}
	if okIter && maxIter < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "max_iterations",
			Code:    builders.ParamErrOutOfRange,
			Message: "max_iterations must be at least 1",
		})
	}
	if okNeighbors && neighbors < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "neighbors_count",
			Code:    builders.ParamErrOutOfRange,
			Message: "neighbors_count must be at least 1",
		})
	}

	if len(errs) > 0 {
		return prioritySwapParams{}, &builders.SolverParamsError{Errors: errs}
	}

	return prioritySwapParams{
		TabuSize:       tabuSize,
		MaxIterations:  maxIter,
		NeighborsCount: neighbors,
	}, nil
}

func (b prioritySwapBuilder) Validate(rawParams json.RawMessage) error {
	_, err := b.parseAndValidate(rawParams)
	return err
}

func (b prioritySwapBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := b.parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return tabu.NewPrioritySwap(p.TabuSize, p.MaxIterations, p.NeighborsCount, name), nil
}
