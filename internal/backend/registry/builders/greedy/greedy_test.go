package greedy

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
)

func TestEarliestCompletionBuilder(t *testing.T) {
	list := All()
	require.Len(t, list, 1)
	b := list[0]

	require.NoError(t, b.Validate(json.RawMessage(`{}`)))
	require.NoError(t, b.Validate(nil))
	require.NoError(t, b.Validate(json.RawMessage(`null`)))

	s, err := b.Build("greedy", json.RawMessage(`{}`))
	require.NoError(t, err)
	assert.NotNil(t, s)

	err = b.Validate(json.RawMessage(`{"unexpected": 1}`))
	var paramsErr *builders.SolverParamsError
	require.True(t, errors.As(err, &paramsErr))
	require.Len(t, paramsErr.Errors, 1)
	assert.Equal(t, builders.ParamErrUnknownField, paramsErr.Errors[0].Code)
	assert.Equal(t, "unexpected", paramsErr.Errors[0].Field)
}
