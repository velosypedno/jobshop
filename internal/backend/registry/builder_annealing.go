package registry

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver"
)

type annealingPrioritySwapParams struct {
	InitialTemp      float64
	MinTemp          float64
	Alpha            float64
	Iterations       int
	SwapsPerMutation int
}

type annealingPrioritySwapBuilder struct{}

func newAnnealingPrioritySwapBuilder() Builder {
	return annealingPrioritySwapBuilder{}
}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (annealingPrioritySwapBuilder) Info() BuilderInfo {
	return BuilderInfo{
		Family:      FamilySimulatedAnnealing,
		Subtype:     "priority_swap",
		Version:     "2026.12.17.1",
		DisplayName: "Simulated Annealing (Priority Swap)",
		Description: "Optimizes operation priority weights via thermodynamic simulated annealing, generating neighbor schedules by swapping priority weights between operations.",
		Deprecated:  false,
		ParamSchema: JSONSchema{
			Schema:      JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Simulated Annealing Parameters",
			Description: "Controls the cooling schedule, iterations per temperature step, and mutation intensity.",
			Properties: map[string]PropertySchema{
				"initial_temp": {
					Type:             "number",
					Title:            "Initial Temperature",
					Description:      "Starting temperature; higher values allow accepting worse solutions more frequently early on. Must be greater than min_temp.",
					Default:          1000.0,
					ExclusiveMinimum: floatPtr(0),
				},
				"min_temp": {
					Type:             "number",
					Title:            "Minimum Temperature",
					Description:      "Stopping temperature threshold. Must be strictly positive and less than initial_temp.",
					Default:          0.1,
					ExclusiveMinimum: floatPtr(0),
				},
				"alpha": {
					Type:             "number",
					Title:            "Cooling Factor (Alpha)",
					Description:      "Geometric cooling multiplier applied after each temperature step (0 < alpha < 1).",
					Default:          0.95,
					ExclusiveMinimum: floatPtr(0),
					ExclusiveMaximum: floatPtr(1),
				},
				"iterations": {
					Type:        "integer",
					Title:       "Iterations per Temperature",
					Description: "Number of neighbor evaluations performed at each temperature level.",
					Default:     100,
					Minimum:     floatPtr(1),
				},
				"swaps_per_mutation": {
					Type:        "integer",
					Title:       "Swaps per Mutation",
					Description: "Number of pairwise priority weight swaps applied to produce a neighbor state.",
					Default:     1,
					Minimum:     floatPtr(1),
				},
			},
			Required: []string{
				"initial_temp",
				"min_temp",
				"alpha",
				"iterations",
				"swaps_per_mutation",
			},
			AdditionalProperties: boolPtr(false),
		},
	}
}

func (annealingPrioritySwapBuilder) parseAndValidate(rawParams json.RawMessage) (annealingPrioritySwapParams, error) {
	obj, parseErr := parseParamObject(rawParams)
	if parseErr != nil {
		return annealingPrioritySwapParams{}, parseErr
	}

	var errs []ParamValidationError
	allowed := map[string]struct{}{
		"initial_temp":       {},
		"min_temp":           {},
		"alpha":              {},
		"iterations":         {},
		"swaps_per_mutation": {},
	}
	checkUnknownFields(obj, allowed, &errs)

	initialTemp, okInitial := decodeRequiredFloat(obj, "initial_temp", &errs)
	minTemp, okMin := decodeRequiredFloat(obj, "min_temp", &errs)
	alpha, okAlpha := decodeRequiredFloat(obj, "alpha", &errs)
	iterations, okIter := decodeRequiredInt(obj, "iterations", &errs)
	swaps, okSwaps := decodeRequiredInt(obj, "swaps_per_mutation", &errs)

	if okInitial && initialTemp <= 0 {
		errs = append(errs, ParamValidationError{
			Field:   "initial_temp",
			Code:    ParamErrOutOfRange,
			Message: "initial_temp must be greater than 0",
		})
	}
	if okMin && minTemp <= 0 {
		errs = append(errs, ParamValidationError{
			Field:   "min_temp",
			Code:    ParamErrOutOfRange,
			Message: "min_temp must be greater than 0",
		})
	}
	if okInitial && okMin && initialTemp > 0 && minTemp > 0 && minTemp >= initialTemp {
		errs = append(errs, ParamValidationError{
			Field:   "min_temp",
			Code:    ParamErrCrossFieldConstraint,
			Message: "min_temp must be strictly less than initial_temp",
		})
	}
	if okAlpha && (alpha <= 0 || alpha >= 1) {
		errs = append(errs, ParamValidationError{
			Field:   "alpha",
			Code:    ParamErrOutOfRange,
			Message: "alpha must be strictly between 0 and 1",
		})
	}
	if okIter && iterations < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "iterations",
			Code:    ParamErrOutOfRange,
			Message: "iterations must be at least 1",
		})
	}
	if okSwaps && swaps < 1 {
		errs = append(errs, ParamValidationError{
			Field:   "swaps_per_mutation",
			Code:    ParamErrOutOfRange,
			Message: "swaps_per_mutation must be at least 1",
		})
	}

	if len(errs) > 0 {
		return annealingPrioritySwapParams{}, &SolverParamsError{Errors: errs}
	}

	return annealingPrioritySwapParams{
		InitialTemp:      initialTemp,
		MinTemp:          minTemp,
		Alpha:            alpha,
		Iterations:       iterations,
		SwapsPerMutation: swaps,
	}, nil
}

func (b annealingPrioritySwapBuilder) Validate(rawParams json.RawMessage) error {
	_, err := b.parseAndValidate(rawParams)
	return err
}

func (b annealingPrioritySwapBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := b.parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return solver.NewAnnealing(p.InitialTemp, p.MinTemp, p.Alpha, p.Iterations, p.SwapsPerMutation, name), nil
}
