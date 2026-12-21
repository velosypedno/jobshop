package runset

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
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	runsetservice "github.com/velosypedno/jobshop/internal/backend/services/run_set"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type mockProblemRepo struct{ items map[uuid.UUID]domain.Problem }

func (m *mockProblemRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Problem, error) {
	p, ok := m.items[id]
	if !ok {
		return domain.Problem{}, sql.ErrNoRows
	}
	return p, nil
}

type mockSolverRepo struct{ items map[uuid.UUID]domain.Solver }

func (m *mockSolverRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Solver, error) {
	s, ok := m.items[id]
	if !ok {
		return domain.Solver{}, sql.ErrNoRows
	}
	return s, nil
}

type mockRunSetRepo struct {
	sets map[uuid.UUID]domain.RunSet
	runs *mockRunRepo
}

func (m *mockRunSetRepo) Create(_ context.Context, spec domain.CreateRunSetSpec) (uuid.UUID, error) {
	id := uuid.New()
	m.sets[id] = domain.RunSet{
		ID:          id,
		BatchID:     spec.BatchID,
		ProblemID:   spec.ProblemID,
		SolverID:    spec.SolverID,
		CreatedAt:   time.Now().UTC(),
		Name:        spec.Name,
		Description: spec.Description,
		PlannedRuns: spec.PlannedRuns,
	}
	return id, nil
}

func (m *mockRunSetRepo) summary(rs domain.RunSet) domain.RunSetSummary {
	var c domain.RunCounts
	for _, r := range m.runs.items {
		if r.RunSetID == rs.ID {
			c.Total++
			switch r.Status {
			case domain.RunStatusPending:
				c.Pending++
			case domain.RunStatusRunning:
				c.Running++
			case domain.RunStatusCompleted:
				c.Completed++
			case domain.RunStatusFailed:
				c.Failed++
			}
		}
	}
	return domain.RunSetSummary{RunSet: rs, Counts: c}
}

func (m *mockRunSetRepo) GetByID(_ context.Context, id uuid.UUID) (domain.RunSetSummary, error) {
	rs, ok := m.sets[id]
	if !ok {
		return domain.RunSetSummary{}, sql.ErrNoRows
	}
	return m.summary(rs), nil
}

func (m *mockRunSetRepo) List(_ context.Context, _ domain.RunSetFilter) ([]domain.RunSetSummary, int, error) {
	out := make([]domain.RunSetSummary, 0, len(m.sets))
	for _, rs := range m.sets {
		out = append(out, m.summary(rs))
	}
	return out, len(out), nil
}

func (m *mockRunSetRepo) UpdateMetadata(_ context.Context, id uuid.UUID, name *string, description *string) error {
	rs, ok := m.sets[id]
	if !ok {
		return sql.ErrNoRows
	}
	rs.Name = name
	rs.Description = description
	m.sets[id] = rs
	return nil
}

func (m *mockRunSetRepo) Delete(_ context.Context, id uuid.UUID) error {
	delete(m.sets, id)
	return nil
}

func (m *mockRunSetRepo) ListMetrics(_ context.Context, runSetID uuid.UUID) ([]domain.RunMetricPoint, error) {
	if _, ok := m.sets[runSetID]; !ok {
		return nil, sql.ErrNoRows
	}
	out := make([]domain.RunMetricPoint, 0)
	for _, r := range m.runs.items {
		if r.RunSetID == runSetID && r.Status == domain.RunStatusCompleted && r.SolutionSummary != nil {
			var rt int64
			if r.RuntimeMs != nil {
				rt = *r.RuntimeMs
			}
			out = append(out, domain.RunMetricPoint{
				RunID:           r.ID,
				RunIndex:        r.RunIndex,
				MakespanSeconds: r.SolutionSummary.MakespanSeconds,
				Utilization:     r.SolutionSummary.Utilization,
				RuntimeMs:       rt,
			})
		}
	}
	return out, nil
}

type mockRunRepo struct{ items map[uuid.UUID]domain.Run }

func (m *mockRunRepo) CreateMany(_ context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error) {
	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now().UTC()
	for _, spec := range specs {
		id := uuid.New()
		m.items[id] = domain.Run{
			ID:        id,
			RunSetID:  spec.RunSetID,
			RunIndex:  spec.RunIndex,
			Status:    domain.RunStatusPending,
			CreatedAt: now,
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (m *mockRunRepo) List(_ context.Context, filter domain.RunFilter) ([]domain.Run, int, error) {
	var out []domain.Run
	for _, r := range m.items {
		if filter.RunSetID != nil && r.RunSetID != *filter.RunSetID {
			continue
		}
		out = append(out, r)
	}
	return out, len(out), nil
}

type mockDispatcher struct{ submitted []runner.Task }

func (m *mockDispatcher) Submit(task runner.Task) { m.submitted = append(m.submitted, task) }

func TestRunSetHandlersLifecycle(t *testing.T) {
	gin.SetMode(gin.TestMode)
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	orphanSolverID := uuid.New()

	probRepo := &mockProblemRepo{items: map[uuid.UUID]domain.Problem{probID: {ID: probID}}}
	solverRepo := &mockSolverRepo{
		items: map[uuid.UUID]domain.Solver{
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
	runRepo := &mockRunRepo{items: make(map[uuid.UUID]domain.Run)}
	runSetRepo := &mockRunSetRepo{sets: make(map[uuid.UUID]domain.RunSet), runs: runRepo}
	dispatcher := &mockDispatcher{}
	logger := zap.NewNop()

	svc := runsetservice.New(probRepo, solverRepo, runSetRepo, runRepo, reg, dispatcher)

	router := gin.New()
	g := router.Group("/api/v1/run-sets")
	g.POST("", NewCreateHandler(svc, logger))
	g.GET("", NewListHandler(svc, logger))
	g.GET("/:id", NewGetHandler(svc, logger))
	g.GET("/:id/metrics", NewMetricsHandler(svc, logger))
	g.PATCH("/:id", NewUpdateMetadataHandler(svc, logger))
	g.DELETE("/:id", NewDeleteHandler(svc, logger))

	t.Run("create rejects unavailable builder", func(t *testing.T) {
		body := `{"problem_id":"` + probID.String() + `","solver_id":"` + orphanSolverID.String() + `","runs_count":3}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/run-sets", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusUnprocessableEntity, w.Code)
		var errResp handlers.ErrorResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
		assert.Equal(t, handlers.ErrCodeBuilderNotFound, errResp.Error)
	})

	var runSetID string
	t.Run("create standalone run set with 5 runs", func(t *testing.T) {
		body := `{"problem_id":"` + probID.String() + `","solver_id":"` + solverID.String() + `","runs_count":5,"name":"SA Calibration"}`
		req := httptest.NewRequest(http.MethodPost, "/api/v1/run-sets", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp createRunSetResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		runSetID = resp.ID.String()
		assert.Equal(t, 5, resp.RunsCount)
		assert.Equal(t, domain.AggregateStatusPending, resp.Status)
		assert.Len(t, dispatcher.submitted, 5)
	})

	t.Run("get returns run set summary", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/run-sets/"+runSetID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp RunSetResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, 5, resp.PlannedRuns)
		assert.Equal(t, 5, resp.Counts.Total)
	})

	t.Run("get metrics returns empty array before completion", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/run-sets/"+runSetID+"/metrics", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp listRunSetMetricsResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Empty(t, resp.Items)
	})

	t.Run("patch updates metadata", func(t *testing.T) {
		body := `{"name":"Renamed Set","description":"Note"}`
		req := httptest.NewRequest(http.MethodPatch, "/api/v1/run-sets/"+runSetID, bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp RunSetResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		require.NotNil(t, resp.Name)
		assert.Equal(t, "Renamed Set", *resp.Name)
		require.NotNil(t, resp.Description)
		assert.Equal(t, "Note", *resp.Description)
	})

	t.Run("delete removes run set", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/v1/run-sets/"+runSetID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		require.Equal(t, http.StatusNoContent, w.Code)
	})
}
