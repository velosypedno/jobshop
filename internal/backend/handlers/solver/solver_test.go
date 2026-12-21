package solver

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	dagrandom "github.com/velosypedno/jobshop/pkg/dag/solver/random"
	"go.uber.org/zap"
)

type mockSolverRepo struct {
	records map[uuid.UUID]domain.Solver
}

func newMockSolverRepo() *mockSolverRepo {
	return &mockSolverRepo{records: make(map[uuid.UUID]domain.Solver)}
}

func (m *mockSolverRepo) Create(_ context.Context, name string, description *string, family, subtype, version string, params json.RawMessage) (uuid.UUID, error) {
	id := uuid.New()
	if len(bytes.TrimSpace(params)) == 0 {
		params = json.RawMessage(`{}`)
	}
	m.records[id] = domain.Solver{
		ID:          id,
		CreatedAt:   time.Now().UTC(),
		Name:        name,
		Description: description,
		Family:      family,
		Subtype:     subtype,
		Version:     version,
		Params:      params,
	}
	return id, nil
}

func (m *mockSolverRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Solver, error) {
	rec, ok := m.records[id]
	if !ok {
		return domain.Solver{}, sql.ErrNoRows
	}
	return rec, nil
}

func (m *mockSolverRepo) List(_ context.Context, filter domain.SolverFilter) ([]domain.Solver, int, error) {
	out := make([]domain.Solver, 0, len(m.records))
	for _, rec := range m.records {
		if filter.Family != "" && rec.Family != filter.Family {
			continue
		}
		out = append(out, rec)
	}
	return out, len(out), nil
}

func (m *mockSolverRepo) UpdateMetadata(_ context.Context, id uuid.UUID, name string, description *string) error {
	rec, ok := m.records[id]
	if !ok {
		return sql.ErrNoRows
	}
	rec.Name = name
	rec.Description = description
	m.records[id] = rec
	return nil
}

func (m *mockSolverRepo) Delete(_ context.Context, id uuid.UUID) error {
	delete(m.records, id)
	return nil
}

type deprecatedStubBuilder struct{}

func (deprecatedStubBuilder) Info() builders.BuilderInfo {
	return builders.BuilderInfo{
		SolverMeta: core.SolverMeta{
			Family:  core.SolverFamilyGreedy,
			Subtype: "legacy_spt",
			Version: "2026.01.01.1",
		},
		DisplayName: "Legacy Greedy SPT",
		Deprecated:  true,
		ParamSchema: builders.JSONSchema{
			Schema:     builders.JSONSchemaDraft202012,
			Type:       "object",
			Properties: map[string]builders.PropertySchema{},
		},
	}
}
func (deprecatedStubBuilder) Validate(_ json.RawMessage) error { return nil }
func (deprecatedStubBuilder) Build(_ string, _ json.RawMessage) (core.Solver, error) {
	return dagrandom.NewDefault(), nil
}

func setupSolverTestRouter(t *testing.T) (*gin.Engine, *registry.Registry, *mockSolverRepo) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	reg, err := registry.Default()
	require.NoError(t, err)
	require.NoError(t, reg.Register(deprecatedStubBuilder{}))

	repo := newMockSolverRepo()
	svc := solverservice.New(reg, repo)
	logger := zap.NewNop()

	router := gin.New()
	g := router.Group("/api/v1/solvers")
	g.POST("", NewCreateHandler(svc, logger))
	g.POST("/validate", NewValidateHandler(svc, logger))
	g.GET("", NewListHandler(svc, logger))
	g.GET("/:id", NewGetHandler(svc, logger))
	g.PATCH("/:id", NewUpdateMetadataHandler(svc, logger))
	g.DELETE("/:id", NewDeleteHandler(svc, logger))

	return router, reg, repo
}

func TestSolverHandlersLifecycle(t *testing.T) {
	router, _, repo := setupSolverTestRouter(t)

	t.Run("validate valid annealing params", func(t *testing.T) {
		body := `{
			"family": "simulated_annealing",
			"subtype": "default",
			"version": "2026.12.17.1",
			"params": {
				"initial_temp": 1000,
				"min_temp": 0.1,
				"alpha": 0.95,
				"iterations": 100,
				"swaps_per_mutation": 1
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/solvers/validate", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		assert.JSONEq(t, `{"valid": true}`, w.Body.String())
	})

	t.Run("create rejects invalid params", func(t *testing.T) {
		body := `{
			"name": "Broken SA",
			"family": "simulated_annealing",
			"subtype": "default",
			"version": "2026.12.17.1",
			"params": {
				"initial_temp": 10,
				"min_temp": 20,
				"alpha": 0.95,
				"iterations": 100,
				"swaps_per_mutation": 1
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/solvers", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusUnprocessableEntity, w.Code)
		var errResp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
		assert.Equal(t, handlers.ErrCodeInvalidSolverParams, errResp.Error)
		assert.Empty(t, repo.records)
	})

	t.Run("create rejects deprecated builder", func(t *testing.T) {
		body := `{
			"name": "Old Greedy",
			"family": "greedy",
			"subtype": "legacy_spt",
			"version": "2026.01.01.1",
			"params": {}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/solvers", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusUnprocessableEntity, w.Code)
		var errResp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
		assert.Equal(t, handlers.ErrCodeBuilderDeprecated, errResp.Error)
	})

	t.Run("create rejects empty name", func(t *testing.T) {
		body := `{
			"name": "   ",
			"family": "random",
			"subtype": "default",
			"version": "2026.12.17.1",
			"params": {}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/solvers", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusBadRequest, w.Code)
	})

	var createdID string
	t.Run("create valid solver", func(t *testing.T) {
		body := `{
			"name": "Fast SA",
			"description": "Quick cooling preset",
			"family": "simulated_annealing",
			"subtype": "default",
			"version": "2026.12.17.1",
			"params": {
				"initial_temp": 500,
				"min_temp": 0.5,
				"alpha": 0.9,
				"iterations": 50,
				"swaps_per_mutation": 1
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/solvers", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp struct {
			ID string `json:"id"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		createdID = resp.ID
		assert.NotEmpty(t, createdID)
	})

	t.Run("get solver includes availability flags", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/solvers/"+createdID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp solverResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, "Fast SA", resp.Name)
		require.NotNil(t, resp.Description)
		assert.Equal(t, "Quick cooling preset", *resp.Description)
		assert.True(t, resp.IsAvailable)
		assert.False(t, resp.IsDeprecated)
	})

	t.Run("patch updates name and description", func(t *testing.T) {
		body := `{"name": "Renamed SA", "description": "Updated note"}`
		req := httptest.NewRequest(http.MethodPatch, "/api/v1/solvers/"+createdID, bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp solverResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, "Renamed SA", resp.Name)
		require.NotNil(t, resp.Description)
		assert.Equal(t, "Updated note", *resp.Description)
	})

	t.Run("orphaned solver in DB reports is_available=false", func(t *testing.T) {
		orphanID := uuid.New()
		repo.records[orphanID] = domain.Solver{
			ID:        orphanID,
			CreatedAt: time.Now().UTC(),
			Name:      "Removed Builder Solver",
			Family:    "greedy",
			Subtype:   "deleted_variant",
			Version:   "2025.01.01.1",
			Params:    json.RawMessage(`{}`),
		}

		req := httptest.NewRequest(http.MethodGet, "/api/v1/solvers/"+orphanID.String(), nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp solverResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.False(t, resp.IsAvailable)
		assert.False(t, resp.IsDeprecated)
	})

	t.Run("delete solver", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/v1/solvers/"+createdID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusNoContent, w.Code)
	})
}
