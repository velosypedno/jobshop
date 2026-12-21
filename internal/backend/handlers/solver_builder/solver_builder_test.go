package solverbuilder

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

func TestListAndGetHandlers(t *testing.T) {
	gin.SetMode(gin.TestMode)

	reg, err := registry.Default()
	require.NoError(t, err)

	svc := solverservice.New(reg, nil)
	router := gin.New()
	router.GET("/api/v1/solver-builders", NewListHandler(svc))
	router.GET("/api/v1/solver-builders/:family/:subtype/:version", NewGetHandler(svc))

	t.Run("list returns all builders", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/solver-builders", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)

		var resp listBuildersResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Len(t, resp.Builders, 5)
	})

	t.Run("get returns single builder with param schema", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/solver-builders/simulated_annealing/default/2026.12.17.1", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)

		var info builders.BuilderInfo
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &info))
		assert.Equal(t, core.SolverFamilySimulatedAnnealing, info.Family)
		assert.Equal(t, "default", info.Subtype)
		assert.Equal(t, "2026.12.17.1", info.Version)
		assert.Contains(t, info.ParamSchema.Properties, "initial_temp")
	})

	t.Run("get returns 404 for unknown builder", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/solver-builders/greedy/unknown/2026.12.17.1", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusNotFound, w.Code)

		var errResp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
		assert.Equal(t, handlers.ErrCodeBuilderNotFound, errResp.Error)
	})
}
