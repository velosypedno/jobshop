package batch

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
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/runner"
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

type mockBatchRepo struct {
	batches map[uuid.UUID]domain.Batch
	runs    *mockRunRepo
}

func (m *mockBatchRepo) Create(_ context.Context, name string, description *string, runsPerPair int) (uuid.UUID, error) {
	id := uuid.New()
	m.batches[id] = domain.Batch{
		ID:          id,
		CreatedAt:   time.Now().UTC(),
		Name:        name,
		Description: description,
		RunsPerPair: runsPerPair,
	}
	return id, nil
}

func (m *mockBatchRepo) computeCounts(id uuid.UUID) domain.BatchRunCounts {
	var c domain.BatchRunCounts
	for _, r := range m.runs.items {
		if r.BatchID != nil && *r.BatchID == id {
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
	return c
}

func (m *mockBatchRepo) GetByID(_ context.Context, id uuid.UUID) (domain.BatchSummary, error) {
	b, ok := m.batches[id]
	if !ok {
		return domain.BatchSummary{}, sql.ErrNoRows
	}
	return domain.BatchSummary{
		Batch:  b,
		Counts: m.computeCounts(id),
	}, nil
}

func (m *mockBatchRepo) List(_ context.Context, _ domain.BatchFilter) ([]domain.BatchSummary, int, error) {
	out := make([]domain.BatchSummary, 0, len(m.batches))
	for id, b := range m.batches {
		out = append(out, domain.BatchSummary{
			Batch:  b,
			Counts: m.computeCounts(id),
		})
	}
	return out, len(out), nil
}

func (m *mockBatchRepo) UpdateMetadata(_ context.Context, id uuid.UUID, name string, description *string) error {
	b, ok := m.batches[id]
	if !ok {
		return sql.ErrNoRows
	}
	b.Name = name
	b.Description = description
	m.batches[id] = b
	return nil
}

func (m *mockBatchRepo) Delete(_ context.Context, id uuid.UUID) error {
	delete(m.batches, id)
	return nil
}

type mockRunRepo struct{ items map[uuid.UUID]domain.Run }

func (m *mockRunRepo) CreateMany(_ context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error) {
	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now().UTC()
	for _, spec := range specs {
		id := uuid.New()
		m.items[id] = domain.Run{
			ID:        id,
			BatchID:   spec.BatchID,
			ProblemID: spec.ProblemID,
			SolverID:  spec.SolverID,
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
		if filter.BatchID != nil && (r.BatchID == nil || *r.BatchID != *filter.BatchID) {
			continue
		}
		out = append(out, r)
	}
	return out, len(out), nil
}

type mockDispatcher struct{ submitted []runner.Task }

func (m *mockDispatcher) Submit(task runner.Task) { m.submitted = append(m.submitted, task) }

func TestBatchHandlersLifecycle(t *testing.T) {
	gin.SetMode(gin.TestMode)
	reg, err := registry.Default()
	require.NoError(t, err)

	p1, p2 := uuid.New(), uuid.New()
	s1, s2 := uuid.New(), uuid.New()

	probRepo := &mockProblemRepo{items: map[uuid.UUID]domain.Problem{
		p1: {ID: p1},
		p2: {ID: p2},
	}}
	solverRepo := &mockSolverRepo{items: map[uuid.UUID]domain.Solver{
		s1: {ID: s1, Name: "Random", Family: string(core.SolverFamilyRandom), Subtype: "default", Version: "2026.12.17.1"},
		s2: {ID: s2, Name: "SA", Family: string(core.SolverFamilySimulatedAnnealing), Subtype: "default", Version: "2026.12.17.1"},
	}}
	runRepo := &mockRunRepo{items: make(map[uuid.UUID]domain.Run)}
	batchRepo := &mockBatchRepo{batches: make(map[uuid.UUID]domain.Batch), runs: runRepo}
	dispatcher := &mockDispatcher{}
	logger := zap.NewNop()

	router := gin.New()
	g := router.Group("/api/v1/batches")
	g.POST("", NewCreateHandler(probRepo, solverRepo, batchRepo, runRepo, reg, dispatcher, logger))
	g.GET("", NewListHandler(batchRepo, logger))
	g.GET("/:id", NewGetHandler(batchRepo, runRepo, logger))
	g.PATCH("/:id", NewUpdateMetadataHandler(batchRepo, logger))
	g.DELETE("/:id", NewDeleteHandler(batchRepo, logger))

	var batchID string
	t.Run("create cartesian batch 2x2x2 = 8 runs", func(t *testing.T) {
		payload := map[string]any{
			"name":          "Benchmark 1",
			"description":   "Compare Random vs SA",
			"problem_ids":   []string{p1.String(), p2.String()},
			"solver_ids":    []string{s1.String(), s2.String()},
			"runs_per_pair": 2,
		}
		raw, _ := json.Marshal(payload)
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches", bytes.NewReader(raw))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp struct {
			ID        string `json:"id"`
			RunsCount int    `json:"runs_count"`
			Status    string `json:"status"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		batchID = resp.ID
		assert.Equal(t, 8, resp.RunsCount)
		assert.Equal(t, string(domain.BatchStatusPending), resp.Status)
		assert.Len(t, dispatcher.submitted, 8)
	})

	t.Run("get batch returns counts and runs", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/batches/"+batchID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp BatchDetailResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, "Benchmark 1", resp.Name)
		assert.Equal(t, domain.BatchStatusPending, resp.Status)
		assert.Equal(t, 8, resp.Counts.Total)
		assert.Equal(t, 8, resp.Counts.Pending)
		assert.Len(t, resp.Runs, 8)
	})

	t.Run("patch updates batch metadata", func(t *testing.T) {
		body := `{"name":"Benchmark 1 Renamed","description":"Updated"}`
		req := httptest.NewRequest(http.MethodPatch, "/api/v1/batches/"+batchID, bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp BatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, "Benchmark 1 Renamed", resp.Name)
		require.NotNil(t, resp.Description)
		assert.Equal(t, "Updated", *resp.Description)
	})

	t.Run("delete removes batch", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/v1/batches/"+batchID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		require.Equal(t, http.StatusNoContent, w.Code)
	})
}
