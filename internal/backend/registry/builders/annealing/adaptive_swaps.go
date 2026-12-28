package annealing

import (
	"encoding/json"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/annealing"
)

type adaptiveSwapsBuilder struct{}

// IMMUTABILITY RULE: Never change Family, Subtype, or Version of a published builder.
func (adaptiveSwapsBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta:  annealing.AdaptiveSwapsMeta,
		DisplayName: "Simulated Annealing (Adaptive Swaps)",
		Description: "Simulated annealing where swaps per mutation decay proportionally with temperature from swaps_per_mutation down to 1, transitioning from coarse exploration to fine local refinement.",
		Deprecated:  false,
		ParamSchema: builders.JSONSchema{
			Schema:      builders.JSONSchemaDraft202012,
			Type:        "object",
			Title:       "Simulated Annealing (Adaptive Swaps) Parameters",
			Description: "Controls the cooling schedule, iterations per temperature step, and initial mutation intensity (decays proportionally with temperature down to 1).",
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
					Title:       "Initial Swaps per Mutation",
					Description: "Starting number of pairwise priority weight swaps at initial_temp; decays proportionally with temperature down to 1.",
					Default:     5,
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

func (adaptiveSwapsBuilder) Validate(rawParams json.RawMessage) error {
	_, err := (defaultBuilder{}).parseAndValidate(rawParams)
	return err
}

func (adaptiveSwapsBuilder) Build(name string, rawParams json.RawMessage) (core.Solver, error) {
	p, err := (defaultBuilder{}).parseAndValidate(rawParams)
	if err != nil {
		return nil, err
	}
	return annealing.NewAdaptiveSwaps(p.InitialTemp, p.MinTemp, p.Alpha, p.Iterations, p.SwapsPerMutation, name), nil
}
