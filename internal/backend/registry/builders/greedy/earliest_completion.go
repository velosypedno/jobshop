package greedy

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/greedy"
)

func All() []builders.Builder {
	return []builders.Builder{
		earliestCompletionBuilder{},
	}
}

type earliestCompletionBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (earliestCompletionBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  greedy.EarliestCompletionMeta,
		DisplayName: "Greedy (Earliest Completion)",
		Description: "Deterministic greedy scheduler that evaluates all currently ready operations across all jobs at each step and schedules the one with the minimum earliest completion time.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:               builders.JSONSchemaDraft202012,
			Type:                 "object",
			Title:                "Greedy (Earliest Completion) Parameters",
			Description:          "This solver takes no hyperparameters.",
			Properties:           map[string]builders.PropertySchema{},
			AdditionalProperties: builders.BoolPtr(false),
		},
	}
}

func (earliestCompletionBuilder) Validate(rawParams json.RawMessage) error {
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

func (b earliestCompletionBuilder) Build(_ string, rawParams json.RawMessage) (core.Solver, error) {
	if err := b.Validate(rawParams); err != nil {
		return nil, err
	}
	return greedy.NewEarliestCompletion(), nil
}
