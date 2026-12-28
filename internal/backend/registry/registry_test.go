package registry

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"github.com/velosypedno/jobshop/pkg/dag/solver/random"
)

type stubBuilder struct {
	info builders.BuilderInfo
}

func (s stubBuilder) Info() builders.BuilderInfo       { return s.info }
func (s stubBuilder) Validate(_ json.RawMessage) error { return nil }
func (s stubBuilder) Build(_ string, _ json.RawMessage) (core.Solver, error) {
	return random.NewDefault(), nil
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

func TestDefaultRegistry(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	list := reg.List()
	require.Len(t, list, 7)

	assert.Equal(t, core.SolverFamilyGeneticAlgorithm, list[0].Family)
	assert.Equal(t, "arithmetic_crossover", list[0].Subtype)
	assert.Equal(t, core.SolverFamilyGeneticAlgorithm, list[1].Family)
	assert.Equal(t, "default", list[1].Subtype)
	assert.Equal(t, core.SolverFamilyGreedy, list[2].Family)
	assert.Equal(t, "earliest_completion", list[2].Subtype)
	assert.Equal(t, core.SolverFamilyRandom, list[3].Family)
	assert.Equal(t, core.SolverFamilySimulatedAnnealing, list[4].Family)
	assert.Equal(t, "adaptive_swaps", list[4].Subtype)
	assert.Equal(t, core.SolverFamilySimulatedAnnealing, list[5].Family)
	assert.Equal(t, "default", list[5].Subtype)
	assert.Equal(t, core.SolverFamilyTabuSearch, list[6].Family)

	for _, info := range list {
		assert.Equal(t, builders.JSONSchemaDraft202012, info.ParamSchema.Schema)
		assert.Equal(t, "object", info.ParamSchema.Type)
		assert.NotNil(t, info.ParamSchema.AdditionalProperties)
		assert.False(t, *info.ParamSchema.AdditionalProperties)
		assert.False(t, info.Deprecated)
	}
}

func TestListVersionNumericSorting(t *testing.T) {
	reg := New()
	versions := []string{"2026.12.17.2", "2026.12.17.10", "2026.12.17.1", "2026.12.18.1"}
	for _, v := range versions {
		require.NoError(t, reg.Register(stubBuilder{
			info: builders.BuilderInfo{
				SolverMeta: core.SolverMeta{
					Family:  core.SolverFamilyGreedy,
					Subtype: "spt",
					Version: v,
				},
				DisplayName: "Greedy " + v,
			},
		}))
	}

	list := reg.List()
	require.Len(t, list, 4)
	assert.Equal(t, "2026.12.18.1", list[0].Version)
	assert.Equal(t, "2026.12.17.10", list[1].Version)
	assert.Equal(t, "2026.12.17.2", list[2].Version)
	assert.Equal(t, "2026.12.17.1", list[3].Version)
}

func TestRegisterDuplicateAndDeprecated(t *testing.T) {
	reg := New()
	b := stubBuilder{
		info: builders.BuilderInfo{
			SolverMeta: core.SolverMeta{
				Family:  core.SolverFamilyGreedy,
				Subtype: "spt_rule",
				Version: "2026.12.17.1",
			},
			DisplayName: "Greedy SPT",
			Deprecated:  true,
		},
	}

	require.NoError(t, reg.Register(b))
	assert.ErrorIs(t, reg.Register(b), ErrDuplicateBuilder)

	key := b.Info().SolverMeta
	assert.ErrorIs(t, reg.Validate(key, json.RawMessage(`{}`)), ErrBuilderDeprecated)

	found, ok := reg.Get(key)
	require.True(t, ok)
	s, err := found.Build("legacy-greedy", json.RawMessage(`{}`))
	require.NoError(t, err)
	assert.NotNil(t, s)
}

func TestUnknownBuilderReturnsNotFound(t *testing.T) {
	reg, err := Default()
	require.NoError(t, err)

	key := core.SolverMeta{Family: core.SolverFamilyGreedy, Subtype: "missing", Version: "2026.12.17.1"}
	assert.ErrorIs(t, reg.Validate(key, json.RawMessage(`{}`)), ErrBuilderNotFound)

	_, ok := reg.Get(key)
	assert.False(t, ok)
}
