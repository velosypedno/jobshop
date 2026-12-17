package registry

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver"
)

type randomPriorityBuilder struct{}

func newRandomPriorityBuilder() Builder {
	return randomPriorityBuilder{}
}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (randomPriorityBuilder) Info() BuilderInfo {
	return BuilderInfo{
		Family:      FamilyRandom,
		Subtype:     "priority_based",
		Version:     "2026.12.17.1",
		DisplayName: "Random Solver (Priority-Based)",
		Description: "Assigns uniformly random priority weights to all operations and simulates a single feasible schedule. Useful as a fast baseline.",
		Deprecated:  false,
		ParamSchema: JSONSchema{
			Schema:               JSONSchemaDraft202012,
			Type:                 "object",
			Title:                "Random Solver Parameters",
			Description:          "This solver takes no hyperparameters.",
			Properties:           map[string]PropertySchema{},
			AdditionalProperties: boolPtr(false),
		},
	}
}

func (randomPriorityBuilder) Validate(rawParams json.RawMessage) error {
	obj, parseErr := parseParamObject(rawParams)
	if parseErr != nil {
		return parseErr
	}
	var errs []ParamValidationError
	checkUnknownFields(obj, map[string]struct{}{}, &errs)
	if len(errs) > 0 {
		return &SolverParamsError{Errors: errs}
	}
	return nil
}

func (b randomPriorityBuilder) Build(_ string, rawParams json.RawMessage) (core.Solver, error) {
	if err := b.Validate(rawParams); err != nil {
		return nil, err
	}
	return solver.NewRandom(), nil
}
