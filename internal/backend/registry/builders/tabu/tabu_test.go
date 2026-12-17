package tabu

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
	require.Len(t, list, 1)
	b := list[0]

	valid := json.RawMessage(`{"tabu_size": 15, "max_iterations": 500, "neighbors_count": 20}`)
	require.NoError(t, b.Validate(valid))

	s, err := b.Build("Tabu-1", valid)
	require.NoError(t, err)
	assert.Equal(t, "Tabu-1", s.Name())

	err = b.Validate(json.RawMessage(`{"tabu_size": 0}`))
	var paramsErr *builders.SolverParamsError
	require.True(t, errors.As(err, &paramsErr))
	assert.Len(t, paramsErr.Errors, 3) // tabu_size out of range + 2 missing required fields
}
