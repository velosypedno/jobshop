package annealing

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
)

func TestPrioritySwapBuilder(t *testing.T) {
	list := All()
	require.Len(t, list, 2)
	b := list[0]

	valid := json.RawMessage(`{
		"initial_temp": 1000,
		"min_temp": 0.1,
		"alpha": 0.95,
		"iterations": 100,
		"swaps_per_mutation": 2
	}`)
	require.NoError(t, b.Validate(valid))

	s, err := b.Build("SA-1", valid)
	require.NoError(t, err)
	assert.Equal(t, "SA-1", s.Name())

	invalid := json.RawMessage(`{
		"initial_temp": 10,
		"min_temp": 20,
		"alpha": 1.2,
		"iterations": 0,
		"swaps_per_mutation": 1,
		"extra": true
	}`)
	err = b.Validate(invalid)
	var paramsErr *builders.SolverParamsError
	require.True(t, errors.As(err, &paramsErr))

	codes := map[string]builders.ParamErrorCode{}
	for _, pe := range paramsErr.Errors {
		codes[pe.Field] = pe.Code
	}
	assert.Equal(t, builders.ParamErrUnknownField, codes["extra"])
	assert.Equal(t, builders.ParamErrCrossFieldConstraint, codes["min_temp"])
	assert.Equal(t, builders.ParamErrOutOfRange, codes["alpha"])
	assert.Equal(t, builders.ParamErrOutOfRange, codes["iterations"])

	adaptive := list[1]
	assert.Equal(t, "adaptive_swaps", adaptive.Info().Subtype)
	require.NoError(t, adaptive.Validate(valid))
	s2, err := adaptive.Build("SA-Adaptive", valid)
	require.NoError(t, err)
	assert.Equal(t, "SA-Adaptive", s2.Name())
	assert.Equal(t, "adaptive_swaps", s2.Meta().Subtype)
}
