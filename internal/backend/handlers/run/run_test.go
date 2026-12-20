package run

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
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"github.com/velosypedno/jobshop/internal/backend/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockProblemRepo struct {
	items map[uuid.UUID]problemrepo.Record
}

func (m *mockProblemRepo) GetByID(_ context.Context, id uuid.UUID) (problemrepo.Record, error) {
	p, ok := m.items[id]
	if !ok {
		return problemrepo.Record{}, sql.ErrNoRows
	}
	return p, nil
}

type mockSolverRepo struct {
	items map[uuid.UUID]solverrepo.Record
}

func (m *mockSolverRepo) GetByID(_ context.Context, id uuid.UUID) (solverrepo.Record, error) {
	s, ok := m.items[id]
	if !ok {
		return solverrepo.Record{}, sql.ErrNoRows
	}
	return s, nil
}

type mockRunRepo struct {
	items map[uuid.UUID]runrepo.Record
}

func (m *mockRunRepo) Create(_ context.Context, spec runrepo.CreateSpec) (uuid.UUID, error) {
	id := uuid.New()
	m.items[id] = runrepo.Record{
		ID:        id,
		BatchID:   spec.BatchID,
		ProblemID: spec.ProblemID,
		SolverID:  spec.SolverID,
		Status:    runrepo.StatusPending,
		CreatedAt: time.Now().UTC(),
	}
	return id, nil
}

func (m *mockRunRepo) GetByID(_ context.Context, id uuid.UUID) (runrepo.Record, error) {
	r, ok := m.items[id]
	if !ok {
		return runrepo.Record{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *mockRunRepo) List(_ context.Context, _ runrepo.Filter) ([]runrepo.Record, int, error) {
	out := make([]runrepo.Record, 0, len(m.items))
	for _, r := range m.items {
		out = append(out, r)
	}
	return out, len(out), nil
}

func (m *mockRunRepo) Delete(_ context.Context, id uuid.UUID) error {
	delete(m.items, id)
	return nil
}

type mockSolutionRepo struct {
	byRun map[uuid.UUID][]solutionrepo.Record
}

func (m *mockSolutionRepo) ListByRunID(_ context.Context, runID uuid.UUID) ([]solutionrepo.Record, error) {
	return m.byRun[runID], nil
}

type mockDispatcher struct {
	submitted []runner.Task
}

func (m *mockDispatcher) Submit(task runner.Task) {
	m.submitted = append(m.submitted, task)
}

func TestRunHandlersLifecycle(t *testing.T) {
	gin.SetMode(gin.TestMode)

	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	orphanSolverID := uuid.New()

	probRepo := &mockProblemRepo{items: map[uuid.UUID]problemrepo.Record{probID: {ID: probID}}}
	solverRepo := &mockSolverRepo{
		items: map[uuid.UUID]solverrepo.Record{
			solverID: {
				ID:      solverID,
				Name:    "Random",
				Family:  string(core.SolverFamilyRandom),
				Subtype: "default",
				Version: "2026.12.17.1",
			},
			orphanSolverID: {
				ID:      orphanSolverID,
				Name:    "Gone",
				Family:  string(core.SolverFamilyGreedy),
				Subtype: "removed",
				Version: "2025.01.01.1",
			},
		},
	}
	runRepo := &mockRunRepo{items: make(map[uuid.UUID]runrepo.Record)}
	solRepo := &mockSolutionRepo{byRun: make(map[uuid.UUID][]solutionrepo.Record)}
	dispatcher := &mockDispatcher{}
	logger := zap.NewNop()

	router := gin.New()
	g := router.Group("/api/v1/runs")
	g.POST("", NewCreateHandler(probRepo, solverRepo, runRepo, reg, dispatcher, logger))
	g.GET("", NewListHandler(runRepo, logger))
	g.GET("/:id", NewGetHandler(runRepo, solRepo, logger))
	g.DELETE("/:id", NewDeleteHandler(runRepo, logger))

	t.Run("create rejects unavailable builder", func(t *testing.T) {
		body := `{"problem_id":"` + probID.String() + `","solver_id":"` + orphanSolverID.String() + `"}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/runs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusUnprocessableEntity, w.Code)
		var errResp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
		assert.Equal(t, handlers.ErrCodeBuilderNotFound, errResp.Error)
	})

	var createdID string
	t.Run("create queues run asynchronously", func(t *testing.T) {
		body := `{"problem_id":"` + probID.String() + `","solver_id":"` + solverID.String() + `"}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/runs", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp struct {
			ID     string `json:"id"`
			Status string `json:"status"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		createdID = resp.ID
		assert.Equal(t, string(runrepo.StatusPending), resp.Status)
		require.Len(t, dispatcher.submitted, 1)
		assert.Equal(t, createdID, dispatcher.submitted[0].ID.String())
	})

	t.Run("get returns run and solutions", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/runs/"+createdID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp RunDetailResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, createdID, resp.ID.String())
		assert.Empty(t, resp.Solutions)
	})

	t.Run("delete removes run", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/v1/runs/"+createdID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusNoContent, w.Code)
	})
}
