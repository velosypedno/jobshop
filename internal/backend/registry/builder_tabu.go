package registry

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver"
)

type tabuPrioritySwapParams struct {
	TabuSize       int
	MaxIterations  int
	NeighborsCount int
}

type tabuPrioritySwapBuilder struct{}

func newTabuPrioritySwapBuilder() Builder {
	return tabuPrioritySwapBuilder{}
}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (tabuPrioritySwapBuilder) Info() BuilderInfo {
	return BuilderInfo{
		Family:      FamilyTabuSearch,
		Subtype:     "priority_swap",
		Version:     "2026.12.17.1",
		DisplayName: "Tabu Search (Priority Swap)",
		Description: "Explores operation priority weight permutations using short-term tabu memory over pairwise swaps with aspiration criteria.",
		Deprecated:  false,
		ParamSchema: JSONSchema{
			Schema:      JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Tabu Search Parameters",
			Description: "Controls tabu tenure, iteration budget, and neighborhood sample size per step.",
			Properties: map[string]PropertySchema{
				"tabu_size": {
					Type:        "integer",
					Title:       "Tabu List Size (Tenure)",
					Description: "Number of iterations a swap move remains forbidden in the tabu list.",
					Default:     15,
					Minimum:     floatPtr(1),
				},
				"max_iterations": {
					Type:        "integer",
					Title:       "Max Iterations",
					Description: "Total number of search steps to execute.",
					Default:     500,
					Minimum:     floatPtr(1),
				},
				"neighbors_count": {
					Type:        "integer",
					Title:       "Neighbors per Step",
					Description: "Number of candidate swap neighbors evaluated on each iteration.",
					Default:     20,
					Minimum:     floatPtr(1),
				},
			},
			Required: []string{
				"tabu_size",
				"max_iterations",
				"neighbors_count",
			},
			AdditionalProperties: boolPtr(false),
		},
	}
}

func (tabuPrioritySwapBuilder) parseAndValidate(rawParams json.RawMessage) (tabuPrioritySwapParams, error) {
	obj, parseErr := parseParamObject(rawParams)
	if parseErr != nil {
		return tabuPrioritySwapParams{}, parseErr
	}

	var errs []ParamValidationError
	allowed := map[string]struct{}{
		"tabu_size":       {},
		"max_iterations":  {},
		"neighbors_count": {},
	}
	checkUnknownFields(obj, allowed, &errs)

	tabuSize, okTabu := decodeRequiredInt(obj, "tabu_size", &errs)
	maxIter, okIter := decodeRequiredInt(obj, "max_iterations", &errs)
	neighbors, okNeighbors := decodeRequiredInt(obj, "neighbors_count", &errs)

	if okTabu && tabuSize < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "tabu_size",
			Code:    ParamErrOutOfRange,
			Message: "tabu_size must be at least 1",
		})
	}
	if okIter && maxIter < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "max_iterations",
			Code:    ParamErrOutOfRange,
			Message: "max_iterations must be at least 1",
		})
	}
	if okNeighbors && neighbors < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "neighbors_count",
			Code:    ParamErrOutOfRange,
			Message: "neighbors_count must be at least 1",
		})
	}

	if len(errs) > 0 {
		return tabuPrioritySwapParams{}, &SolverParamsError{Errors: errs}
	}

	return tabuPrioritySwapParams{
		TabuSize:       tabuSize,
		MaxIterations:  maxIter,
		NeighborsCount: neighbors,
	}, nil
}

func (b tabuPrioritySwapBuilder) Validate(rawParams json.RawMessage) error {
	_, err := b.parseAndValidate(rawParams)
	return err
}

func (b tabuPrioritySwapBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := b.parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return solver.NewTabu(p.TabuSize, p.MaxIterations, p.NeighborsCount, name), nil
}
