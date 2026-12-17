package annealing

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/annealing"
)

func All() []builders.Builder {
	return []builders.Builder{
		prioritySwapBuilder{},
	}
}

type prioritySwapParams struct {
	InitialTemp      float64
	MinTemp          float64
	Alpha            float64
	Iterations       int
	SwapsPerMutation int
}

type prioritySwapBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (prioritySwapBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  annealing.PrioritySwapMeta,
		DisplayName: "Simulated Annealing (Priority Swap)",
		Description: "Optimizes operation priority weights via thermodynamic simulated annealing, generating neighbor schedules by swapping priority weights between operations.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:      builders.JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Simulated Annealing Parameters",
			Description: "Controls the cooling schedule, iterations per temperature step, and mutation intensity.",
			Properties: map[string]builders.PropertySchema{
				"initial_temp": {
					Type:             "number",
					Title:            "Initial Temperature",
					Description:      "Starting temperature; higher values allow accepting worse solutions more frequently early on. Must be greater than min_temp.",
					Default:          1000.0,
					ExclusiveMinimum: builders.FloatPtr(0),
				},
				"min_temp": {
					Type:             "number",
					Title:            "Minimum Temperature",
					Description:      "Stopping temperature threshold. Must be strictly positive and less than initial_temp.",
					Default:          0.1,
					ExclusiveMinimum: builders.FloatPtr(0),
				},
				"alpha": {
					Type:             "number",
					Title:            "Cooling Factor (Alpha)",
					Description:      "Geometric cooling multiplier applied after each temperature step (0 < alpha < 1).",
					Default:          0.95,
					ExclusiveMinimum: builders.FloatPtr(0),
					ExclusiveMaximum: builders.FloatPtr(1),
				},
				"iterations": {
					Type:        "integer",
					Title:       "Iterations per Temperature",
					Description: "Number of neighbor evaluations performed at each temperature level.",
					Default:     100,
					Minimum:     builders.FloatPtr(1),
				},
				"swaps_per_mutation": {
					Type:        "integer",
					Title:       "Swaps per Mutation",
					Description: "Number of pairwise priority weight swaps applied to produce a neighbor state.",
					Default:     1,
					Minimum:     builders.FloatPtr(1),
				},
			},
			Required: []string{
				"initial_temp",
				"min_temp",
				"alpha",
				"iterations",
				"swaps_per_mutation",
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
		"initial_temp":       {},
		"min_temp":           {},
		"alpha":              {},
		"iterations":         {},
		"swaps_per_mutation": {},
	}
	builders.CheckUnknownFields(obj, allowed, &errs)

	initialTemp, okInitial := builders.DecodeRequiredFloat(obj, "initial_temp", &errs)
	minTemp, okMin := builders.DecodeRequiredFloat(obj, "min_temp", &errs)
	alpha, okAlpha := builders.DecodeRequiredFloat(obj, "alpha", &errs)
	iterations, okIter := builders.DecodeRequiredInt(obj, "iterations", &errs)
	swaps, okSwaps := builders.DecodeRequiredInt(obj, "swaps_per_mutation", &errs)

	if okInitial && initialTemp <= 0 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "initial_temp",
			Code:    builders.ParamErrOutOfRange,
			Message: "initial_temp must be greater than 0",
		})
	}
	if okMin && minTemp <= 0 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "min_temp",
			Code:    builders.ParamErrOutOfRange,
			Message: "min_temp must be greater than 0",
		})
	}
	if okInitial && okMin && initialTemp > 0 && minTemp > 0 && minTemp >= initialTemp {
		errs = append(errs, builders.ParamValidationError{
			Field:   "min_temp",
			Code:    builders.ParamErrCrossFieldConstraint,
			Message: "min_temp must be strictly less than initial_temp",
		})
	}
	if okAlpha && (alpha <= 0 || alpha >= 1) {
		errs = append(errs, builders.ParamValidationError{
			Field:   "alpha",
			Code:    builders.ParamErrOutOfRange,
			Message: "alpha must be strictly between 0 and 1",
		})
	}
	if okIter && iterations < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "iterations",
			Code:    builders.ParamErrOutOfRange,
			Message: "iterations must be at least 1",
		})
	}
	if okSwaps && swaps < 1 {
		errs = append(errs, builders.ParamValidationError{
			Field:   "swaps_per_mutation",
			Code:    builders.ParamErrOutOfRange,
			Message: "swaps_per_mutation must be at least 1",
		})
	}

	if len(errs) > 0 {
		return prioritySwapParams{}, &builders.SolverParamsError{Errors: errs}
	}

	return prioritySwapParams{
		InitialTemp:      initialTemp,
		MinTemp:          minTemp,
		Alpha:            alpha,
		Iterations:       iterations,
		SwapsPerMutation: swaps,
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
	return annealing.NewPrioritySwap(p.InitialTemp, p.MinTemp, p.Alpha, p.Iterations, p.SwapsPerMutation, name), nil
}
