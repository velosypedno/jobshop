package search

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"go.uber.org/zap"
)

type stubConfigSearch struct{ items []repos.FactoryConfigRecord }

func (s stubConfigSearch) List(_ context.Context, _ repos.FactoryConfigFilter) ([]repos.FactoryConfigRecord, int, error) {
	return s.items, len(s.items), nil
}

type stubProblemSearch struct{ items []repos.ProblemRecord }

func (s stubProblemSearch) List(_ context.Context, _ repos.ProblemFilter) ([]repos.ProblemRecord, int, error) {
	return s.items, len(s.items), nil
}

type stubSolverSearch struct{ items []repos.SolverRecord }

func (s stubSolverSearch) List(_ context.Context, _ repos.SolverFilter) ([]repos.SolverRecord, int, error) {
	return s.items, len(s.items), nil
}

func TestSearchHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	reg, err := registry.Default()
	require.NoError(t, err)

	cfgName := "Alpha Factory"
	router := gin.New()
	router.GET("/api/v1/search", NewSearchHandler(
		stubConfigSearch{items: []repos.FactoryConfigRecord{{ID: uuid.New(), Name: &cfgName, IsValid: true}}},
		stubProblemSearch{},
		stubSolverSearch{},
		reg,
		zap.NewNop(),
	))

	t.Run("empty query returns empty list", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/search?q=", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp searchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Empty(t, resp.Items)
	})

	t.Run("returns configs and matching builders", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/search?q=annealing&limit=5", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp searchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		require.GreaterOrEqual(t, len(resp.Items), 2)
		assert.Equal(t, "config", resp.Items[0].Kind)
		assert.Equal(t, "builder", resp.Items[1].Kind)
	})
}
