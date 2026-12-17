package random

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/random"
)

func All() []builders.Builder {
	return []builders.Builder{
		priorityBasedBuilder{},
	}
}

type priorityBasedBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (priorityBasedBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  random.PriorityBasedMeta,
		DisplayName: "Random Solver (Priority-Based)",
		Description: "Assigns uniformly random priority weights to all operations and simulates a single feasible schedule. Useful as a fast baseline.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:               builders.JSONSchemaDraft202012,
			Type:                 "object",
			Title:                "Random Solver Parameters",
			Description:          "This solver takes no hyperparameters.",
			Properties:           map[string]builders.PropertySchema{},
			AdditionalProperties: builders.BoolPtr(false),
		},
	}
}

func (priorityBasedBuilder) Validate(rawParams json.RawMessage) error {
	obj, parseErr := builders.ParseParamObject(rawParams)
	if parseErr != nil {
		return parseErr
	}
	var errs []builders.ParamValidationError
	builders.CheckUnknownFields(obj, map[string]struct{}{}, &errs)
	if len(errs) > 0 {
		return &builders.SolverParamsError{Errors: errs}
	}
	return nil
}

func (b priorityBasedBuilder) Build(_ string, rawParams json.RawMessage) (core.Solver, error) {
	if err := b.Validate(rawParams); err != nil {
		return nil, err
	}
	return random.NewPriorityBased(), nil
}
