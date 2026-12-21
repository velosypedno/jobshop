package run

import (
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
	runservice "github.com/velosypedno/jobshop/internal/backend/services/run"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockRunRepo struct {
	items map[uuid.UUID]domain.Run
}

func (m *mockRunRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Run, error) {
	r, ok := m.items[id]
	if !ok {
		return domain.Run{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *mockRunRepo) List(_ context.Context, filter domain.RunFilter) ([]domain.Run, int, error) {
	out := make([]domain.Run, 0, len(m.items))
	for _, r := range m.items {
		if filter.RunSetID != nil && r.RunSetID != *filter.RunSetID {
			continue
		}
		out = append(out, r)
	}
	return out, len(out), nil
}

func (m *mockRunRepo) Delete(_ context.Context, id uuid.UUID) error {
	delete(m.items, id)
	return nil
}

func (m *mockRunRepo) MarkRunning(_ context.Context, _ uuid.UUID, _ time.Time) (bool, error) {
	return false, nil
}
func (m *mockRunRepo) MarkCompleted(_ context.Context, _ uuid.UUID, _ time.Time, _ int64) error {
	return nil
}
func (m *mockRunRepo) MarkFailed(_ context.Context, _ uuid.UUID, _ time.Time, _ string) error {
	return nil
}
func (m *mockRunRepo) FailByStatus(_ context.Context, _ domain.RunStatus, _ time.Time, _ string) (int64, error) {
	return 0, nil
}
func (m *mockRunRepo) ListIDsByStatus(_ context.Context, _ domain.RunStatus) ([]uuid.UUID, error) {
	return nil, nil
}

type mockSolutionRepo struct {
	byRun map[uuid.UUID]domain.Solution
}

func (m *mockSolutionRepo) Create(_ context.Context, _ uuid.UUID, _ domain.SolutionObjectives, _ core.Solution, _ json.RawMessage) (uuid.UUID, error) {
	return uuid.Nil, nil
}
func (m *mockSolutionRepo) GetByID(_ context.Context, _ uuid.UUID) (domain.Solution, error) {
	return domain.Solution{}, sql.ErrNoRows
}

func (m *mockSolutionRepo) GetByRunID(_ context.Context, runID uuid.UUID) (domain.Solution, error) {
	s, ok := m.byRun[runID]
	if !ok {
		return domain.Solution{}, sql.ErrNoRows
	}
	return s, nil
}

func TestRunHandlersLifecycle(t *testing.T) {
	gin.SetMode(gin.TestMode)

	runSetID := uuid.New()
	probID := uuid.New()
	solverID := uuid.New()
	runID := uuid.New()
	solID := uuid.New()

	runRepo := &mockRunRepo{
		items: map[uuid.UUID]domain.Run{
			runID: {
				ID:        runID,
				RunSetID:  runSetID,
				RunIndex:  1,
				ProblemID: probID,
				SolverID:  solverID,
				Status:    domain.RunStatusCompleted,
				CreatedAt: time.Now().UTC(),
				SolutionSummary: &domain.RunSolutionSummary{
					SolutionID:      solID,
					MakespanSeconds: 600,
					Utilization:     0.85,
				},
			},
		},
	}
	solRepo := &mockSolutionRepo{
		byRun: map[uuid.UUID]domain.Solution{
			runID: {
				ID:        solID,
				RunID:     runID,
				CreatedAt: time.Now().UTC(),
				Objectives: domain.SolutionObjectives{
					MakespanSeconds: 600,
					Utilization:     0.85,
				},
				Schedule: json.RawMessage(`{"operations":{}}`),
			},
		},
	}
	logger := zap.NewNop()
	svc := runservice.New(1, runRepo, nil, nil, solRepo, nil, logger)

	router := gin.New()
	g := router.Group("/api/v1/runs")
	g.GET("", NewListHandler(svc, logger))
	g.GET("/:id", NewGetHandler(svc, logger))
	g.DELETE("/:id", NewDeleteHandler(svc, logger))

	t.Run("list filters by run_set_id", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/runs?run_set_id="+runSetID.String(), nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp listRunsResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		require.Len(t, resp.Items, 1)
		assert.Equal(t, runID, resp.Items[0].ID)
		require.NotNil(t, resp.Items[0].SolutionSummary)
		assert.Equal(t, "10m", resp.Items[0].SolutionSummary.MakespanDisplay)
	})

	t.Run("get returns run and single 1:1 solution", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/runs/"+runID.String(), nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp RunDetailResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, runID, resp.ID)
		assert.Equal(t, runSetID, resp.RunSetID)
		require.NotNil(t, resp.Solution)
		assert.Equal(t, solID, resp.Solution.ID)
		assert.Equal(t, "10m", resp.Solution.Objectives.MakespanDisplay)
	})

	t.Run("delete removes run", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/v1/runs/"+runID.String(), nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusNoContent, w.Code)
	})
}
