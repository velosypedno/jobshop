package ga

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
)

func TestGABuilders(t *testing.T) {
	list := All()
	require.Len(t, list, 2)

	valid := json.RawMessage(`{
		"population_size": 50,
		"generations": 100,
		"mutation_rate": 0.1,
		"crossover_rate": 0.8,
		"elitism_ratio": 0.1
	}`)

	for _, b := range list {
		require.NoError(t, b.Validate(valid))

		s, err := b.Build("GA-1", valid)
		require.NoError(t, err)
		assert.Equal(t, "GA-1", s.Name())
		assert.Equal(t, b.Info().SolverMeta, s.Meta())

		err = b.Validate(json.RawMessage(`{
			"population_size": 1,
			"generations": 10,
			"mutation_rate": -0.1,
			"crossover_rate": 1.5,
			"elitism_ratio": 0.2
		}`))
		var paramsErr *builders.SolverParamsError
		require.True(t, errors.As(err, &paramsErr))
		assert.Len(t, paramsErr.Errors, 3)
	}
}
