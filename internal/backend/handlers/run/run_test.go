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
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockProblemRepo struct {
	items map[uuid.UUID]repos.ProblemRecord
}

func (m *mockProblemRepo) GetByID(_ context.Context, id uuid.UUID) (repos.ProblemRecord, error) {
	p, ok := m.items[id]
	if !ok {
		return repos.ProblemRecord{}, sql.ErrNoRows
	}
	return p, nil
}

type mockSolverRepo struct {
	items map[uuid.UUID]repos.SolverRecord
}

func (m *mockSolverRepo) GetByID(_ context.Context, id uuid.UUID) (repos.SolverRecord, error) {
	s, ok := m.items[id]
	if !ok {
		return repos.SolverRecord{}, sql.ErrNoRows
	}
	return s, nil
}

type mockRunRepo struct {
	items map[uuid.UUID]repos.RunRecord
}

func (m *mockRunRepo) Create(_ context.Context, spec repos.CreateRunSpec) (uuid.UUID, error) {
	id := uuid.New()
	m.items[id] = repos.RunRecord{
		ID:        id,
		BatchID:   spec.BatchID,
		ProblemID: spec.ProblemID,
		SolverID:  spec.SolverID,
		Status:    repos.RunStatusPending,
		CreatedAt: time.Now().UTC(),
	}
	return id, nil
}

func (m *mockRunRepo) GetByID(_ context.Context, id uuid.UUID) (repos.RunRecord, error) {
	r, ok := m.items[id]
	if !ok {
		return repos.RunRecord{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *mockRunRepo) List(_ context.Context, _ repos.RunFilter) ([]repos.RunRecord, int, error) {
	out := make([]repos.RunRecord, 0, len(m.items))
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
	byRun map[uuid.UUID][]repos.SolutionRecord
}

func (m *mockSolutionRepo) ListByRunID(_ context.Context, runID uuid.UUID) ([]repos.SolutionRecord, error) {
	return m.byRun[runID], nil
}

type mockEnqueuer struct {
	queued []uuid.UUID
}

func (m *mockEnqueuer) Enqueue(id uuid.UUID) {
	m.queued = append(m.queued, id)
}

func TestRunHandlersLifecycle(t *testing.T) {
	gin.SetMode(gin.TestMode)

	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	orphanSolverID := uuid.New()

	probRepo := &mockProblemRepo{items: map[uuid.UUID]repos.ProblemRecord{probID: {ID: probID}}}
	solverRepo := &mockSolverRepo{
		items: map[uuid.UUID]repos.SolverRecord{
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
	runRepo := &mockRunRepo{items: make(map[uuid.UUID]repos.RunRecord)}
	solRepo := &mockSolutionRepo{byRun: make(map[uuid.UUID][]repos.SolutionRecord)}
	enqueuer := &mockEnqueuer{}
	logger := zap.NewNop()

	router := gin.New()
	g := router.Group("/api/v1/runs")
	g.POST("", NewCreateHandler(probRepo, solverRepo, runRepo, reg, enqueuer, logger))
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
		assert.Equal(t, string(repos.RunStatusPending), resp.Status)
		require.Len(t, enqueuer.queued, 1)
		assert.Equal(t, createdID, enqueuer.queued[0].String())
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
