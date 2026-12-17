package registry

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver"
)

type stubBuilder struct {
	info BuilderInfo
}

func (s stubBuilder) Info() BuilderInfo                   { return s.info }
func (s stubBuilder) Validate(_ json.RawMessage) error    { return nil }
func (s stubBuilder) Build(_ string, _ json.RawMessage) (core.Solver, error) {
	return solver.NewRandom(), nil
}

func TestDefaultRegistry(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	list := reg.List()
	require.Len(t, list, 4)

	// Verify deterministic sorting by family ASC.
	assert.Equal(t, FamilyGeneticAlgorithm, list[0].Family)
	assert.Equal(t, FamilyRandom, list[1].Family)
	assert.Equal(t, FamilySimulatedAnnealing, list[2].Family)
	assert.Equal(t, FamilyTabuSearch, list[3].Family)

	for _, info := range list {
		assert.Equal(t, JSONSchemaDraft202012, info.ParamSchema.Schema)
		assert.Equal(t, "object", info.ParamSchema.Type)
		assert.NotNil(t, info.ParamSchema.AdditionalProperties)
		assert.False(t, *info.ParamSchema.AdditionalProperties)
		assert.False(t, info.Deprecated)
	}
}

func TestVersionAndSubtypeValidation(t *testing.T) {
	assert.NoError(t, ValidateVersion("2026.12.17.1"))
	assert.NoError(t, ValidateVersion("2026.01.05.12"))
	assert.ErrorIs(t, ValidateVersion("2026.12.17"), ErrInvalidBuilderDefinition)
	assert.ErrorIs(t, ValidateVersion("2026.12.17.0"), ErrInvalidBuilderDefinition)
	assert.ErrorIs(t, ValidateVersion("17.12.2026.1"), ErrInvalidBuilderDefinition)
	assert.ErrorIs(t, ValidateVersion("2026.02.30.1"), ErrInvalidBuilderDefinition)

	assert.NoError(t, ValidateSubtype("priority_swap"))
	assert.NoError(t, ValidateSubtype("v2_crossover"))
	assert.ErrorIs(t, ValidateSubtype(""), ErrInvalidBuilderDefinition)
	assert.ErrorIs(t, ValidateSubtype("PrioritySwap"), ErrInvalidBuilderDefinition)
	assert.ErrorIs(t, ValidateSubtype("priority-swap"), ErrInvalidBuilderDefinition)
}

func TestRegisterDuplicateAndDeprecated(t *testing.T) {
	reg := New()
	b := stubBuilder{
		info: BuilderInfo{
			Family:      FamilyGreedy,
			Subtype:     "spt_rule",
			Version:     "2026.12.17.1",
			DisplayName: "Greedy SPT",
			Deprecated:  true,
		},
	}

	require.NoError(t, reg.Register(b))
	assert.ErrorIs(t, reg.Register(b), ErrDuplicateBuilder)

	key := b.Info().Key()
	// Creation with deprecated builder is forbidden.
	assert.ErrorIs(t, reg.ValidateForCreation(key, json.RawMessage(`{}`)), ErrBuilderDeprecated)

	// Instantiating an existing solver with a deprecated builder still works.
	s, err := reg.Build(key, "legacy-greedy", json.RawMessage(`{}`))
	require.NoError(t, err)
	assert.NotNil(t, s)
}

func TestRandomBuilderValidationAndBuild(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	key := BuilderKey{Family: FamilyRandom, Subtype: "priority_based", Version: "2026.12.17.1"}

	require.NoError(t, reg.ValidateForCreation(key, json.RawMessage(`{}`)))
	require.NoError(t, reg.ValidateForCreation(key, nil))
	require.NoError(t, reg.ValidateForCreation(key, json.RawMessage(`null`)))

	s, err := reg.Build(key, "rnd", json.RawMessage(`{}`))
	require.NoError(t, err)
	assert.NotNil(t, s)

	err = reg.ValidateForCreation(key, json.RawMessage(`{"unexpected": 1}`))
	var paramsErr *SolverParamsError
	require.True(t, errors.As(err, &paramsErr))
	require.Len(t, paramsErr.Errors, 1)
	assert.Equal(t, ParamErrUnknownField, paramsErr.Errors[0].Code)
	assert.Equal(t, "unexpected", paramsErr.Errors[0].Field)
}

func TestAnnealingBuilderValidationAndBuild(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	key := BuilderKey{Family: FamilySimulatedAnnealing, Subtype: "priority_swap", Version: "2026.12.17.1"}

	valid := json.RawMessage(`{
		"initial_temp": 1000,
		"min_temp": 0.1,
		"alpha": 0.95,
		"iterations": 100,
		"swaps_per_mutation": 2
	}`)
	require.NoError(t, reg.ValidateForCreation(key, valid))

	s, err := reg.Build(key, "SA-1", valid)
	require.NoError(t, err)
	assert.Equal(t, "SA-1", s.Name())

	// Cross-field & range errors collected together.
	invalid := json.RawMessage(`{
		"initial_temp": 10,
		"min_temp": 20,
		"alpha": 1.2,
		"iterations": 0,
		"swaps_per_mutation": 1,
		"extra": true
	}`)
	err = reg.ValidateForCreation(key, invalid)
	var paramsErr *SolverParamsError
	require.True(t, errors.As(err, &paramsErr))

	codes := map[string]ParamErrorCode{}
	for _, pe := range paramsErr.Errors {
		codes[pe.Field] = pe.Code
	}
	assert.Equal(t, ParamErrUnknownField, codes["extra"])
	assert.Equal(t, ParamErrCrossFieldConstraint, codes["min_temp"])
	assert.Equal(t, ParamErrOutOfRange, codes["alpha"])
	assert.Equal(t, ParamErrOutOfRange, codes["iterations"])
}

func TestTabuBuilderValidationAndBuild(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	key := BuilderKey{Family: FamilyTabuSearch, Subtype: "priority_swap", Version: "2026.12.17.1"}

	valid := json.RawMessage(`{"tabu_size": 15, "max_iterations": 500, "neighbors_count": 20}`)
	require.NoError(t, reg.ValidateForCreation(key, valid))

	s, err := reg.Build(key, "Tabu-1", valid)
	require.NoError(t, err)
	assert.Equal(t, "Tabu-1", s.Name())

	err = reg.ValidateForCreation(key, json.RawMessage(`{"tabu_size": 0}`))
	var paramsErr *SolverParamsError
	require.True(t, errors.As(err, &paramsErr))
	assert.Len(t, paramsErr.Errors, 3) // tabu_size out of range + 2 missing required fields
}

func TestGABuilderValidationAndBuild(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	key := BuilderKey{Family: FamilyGeneticAlgorithm, Subtype: "priority_single_point", Version: "2026.12.17.1"}

	valid := json.RawMessage(`{
		"population_size": 50,
		"generations": 100,
		"mutation_rate": 0.1,
		"crossover_rate": 0.8,
		"elitism_ratio": 0.1
	}`)
	require.NoError(t, reg.ValidateForCreation(key, valid))

	s, err := reg.Build(key, "GA-1", valid)
	require.NoError(t, err)
	assert.Equal(t, "GA-1", s.Name())

	err = reg.ValidateForCreation(key, json.RawMessage(`{
		"population_size": 1,
		"generations": 10,
		"mutation_rate": -0.1,
		"crossover_rate": 1.5,
		"elitism_ratio": 0.2
	}`))
	var paramsErr *SolverParamsError
	require.True(t, errors.As(err, &paramsErr))
	assert.Len(t, paramsErr.Errors, 3)
}
