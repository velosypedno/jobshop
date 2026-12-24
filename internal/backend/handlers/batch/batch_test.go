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
	batchservice "github.com/velosypedno/jobshop/internal/backend/services/batch"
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
	runSets *mockRunSetRepo
	runs    *mockRunRepo
}

func (m *mockBatchRepo) Create(_ context.Context, name string, description *string) (uuid.UUID, error) {
	id := uuid.New()
	m.batches[id] = domain.Batch{
		ID:          id,
		CreatedAt:   time.Now().UTC(),
		Name:        name,
		Description: description,
	}
	return id, nil
}

func (m *mockBatchRepo) summarize(b domain.Batch) domain.BatchSummary {
	var rsCount int
	var c domain.RunCounts
	for _, rs := range m.runSets.items {
		if rs.BatchID != nil && *rs.BatchID == b.ID {
			rsCount++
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
		}
	}
	return domain.BatchSummary{
		Batch:        b,
		RunSetsCount: rsCount,
		Counts:       c,
	}
}

func (m *mockBatchRepo) GetByID(_ context.Context, id uuid.UUID) (domain.BatchSummary, error) {
	b, ok := m.batches[id]
	if !ok {
		return domain.BatchSummary{}, sql.ErrNoRows
	}
	return m.summarize(b), nil
}

func (m *mockBatchRepo) List(_ context.Context, _ domain.BatchFilter) ([]domain.BatchSummary, int, error) {
	out := make([]domain.BatchSummary, 0, len(m.batches))
	for _, b := range m.batches {
		out = append(out, m.summarize(b))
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

type mockRunSetRepo struct {
	items map[uuid.UUID]domain.RunSet
	runs  *mockRunRepo
}

func (m *mockRunSetRepo) CreateMany(_ context.Context, specs []domain.CreateRunSetSpec) ([]uuid.UUID, error) {
	ids := make([]uuid.UUID, 0, len(specs))
	now := time.Now().UTC()
	for _, spec := range specs {
		id := uuid.New()
		m.items[id] = domain.RunSet{
			ID:          id,
			BatchID:     spec.BatchID,
			ProblemID:   spec.ProblemID,
			SolverID:    spec.SolverID,
			CreatedAt:   now,
			PlannedRuns: spec.PlannedRuns,
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (m *mockRunSetRepo) List(_ context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error) {
	var out []domain.RunSetSummary
	for _, rs := range m.items {
		if filter.BatchID != nil && (rs.BatchID == nil || *rs.BatchID != *filter.BatchID) {
			continue
		}
		var c domain.RunCounts
		for _, r := range m.runs.items {
			if r.RunSetID == rs.ID {
				c.Total++
				if r.Status == domain.RunStatusPending {
					c.Pending++
				}
			}
		}
		out = append(out, domain.RunSetSummary{RunSet: rs, Counts: c})
	}
	return out, len(out), nil
}

func (m *mockRunSetRepo) ListBatchMembers(_ context.Context, batchID uuid.UUID) ([]domain.BatchRunSetMember, error) {
	var out []domain.BatchRunSetMember
	for _, rs := range m.items {
		if rs.BatchID != nil && *rs.BatchID == batchID {
			out = append(out, domain.BatchRunSetMember{
				ProblemID:   rs.ProblemID,
				SolverID:    rs.SolverID,
				PlannedRuns: rs.PlannedRuns,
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

type mockNotifier struct{ wakeups int }

func (m *mockNotifier) WakeUp() { m.wakeups++ }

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
	runSetRepo := &mockRunSetRepo{items: make(map[uuid.UUID]domain.RunSet), runs: runRepo}
	batchRepo := &mockBatchRepo{batches: make(map[uuid.UUID]domain.Batch), runSets: runSetRepo, runs: runRepo}
	notifier := &mockNotifier{}
	logger := zap.NewNop()

	svc := batchservice.New(probRepo, solverRepo, batchRepo, runSetRepo, runRepo, reg, notifier)

	router := gin.New()
	g := router.Group("/api/v1/batches")
	g.POST("", NewCreateHandler(svc, logger))
	g.GET("", NewListHandler(svc, logger))
	g.GET("/:id", NewGetHandler(svc, logger))
	g.POST("/:id/expand", NewExpandHandler(svc, logger))
	g.PATCH("/:id", NewUpdateMetadataHandler(svc, logger))
	g.DELETE("/:id", NewDeleteHandler(svc, logger))

	var batchID string
	t.Run("create cartesian batch 2x2x2 = 4 run_sets, 8 runs", func(t *testing.T) {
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
		var resp createBatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		batchID = resp.ID.String()
		assert.Equal(t, 4, resp.RunSetsCount)
		assert.Equal(t, 8, resp.RunsCount)
		assert.Equal(t, domain.AggregateStatusPending, resp.Status)
		assert.Equal(t, 1, notifier.wakeups)
		assert.Len(t, runRepo.items, 8)
	})

	t.Run("get batch returns summary counts", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/batches/"+batchID, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code)
		var resp BatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, "Benchmark 1", resp.Name)
		assert.Equal(t, domain.AggregateStatusPending, resp.Status)
		assert.Equal(t, 4, resp.RunSetsCount)
		assert.Equal(t, 8, resp.Counts.Total)
		assert.Equal(t, 8, resp.Counts.Pending)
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

func TestExpandBatchHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	reg, err := registry.Default()
	require.NoError(t, err)

	p1, p2, p3, p4 := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	s1, s2, s3, s4, s5 := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()

	probRepo := &mockProblemRepo{items: map[uuid.UUID]domain.Problem{
		p1: {ID: p1},
		p2: {ID: p2},
		p3: {ID: p3},
		p4: {ID: p4},
	}}
	solverRepo := &mockSolverRepo{items: map[uuid.UUID]domain.Solver{
		s1: {ID: s1, Name: "S1", Family: string(core.SolverFamilyRandom), Subtype: "default", Version: "2026.12.17.1"},
		s2: {ID: s2, Name: "S2", Family: string(core.SolverFamilySimulatedAnnealing), Subtype: "default", Version: "2026.12.17.1"},
		s3: {ID: s3, Name: "S3", Family: string(core.SolverFamilyTabuSearch), Subtype: "default", Version: "2026.12.17.1"},
		s4: {ID: s4, Name: "S4", Family: string(core.SolverFamilyGeneticAlgorithm), Subtype: "default", Version: "2026.12.17.1"},
		s5: {ID: s5, Name: "S5", Family: string(core.SolverFamilyRandom), Subtype: "default", Version: "2026.12.17.1"},
	}}
	runRepo := &mockRunRepo{items: make(map[uuid.UUID]domain.Run)}
	runSetRepo := &mockRunSetRepo{items: make(map[uuid.UUID]domain.RunSet), runs: runRepo}
	batchRepo := &mockBatchRepo{batches: make(map[uuid.UUID]domain.Batch), runSets: runSetRepo, runs: runRepo}
	notifier := &mockNotifier{}
	logger := zap.NewNop()

	svc := batchservice.New(probRepo, solverRepo, batchRepo, runSetRepo, runRepo, reg, notifier)

	router := gin.New()
	g := router.Group("/api/v1/batches")
	g.POST("", NewCreateHandler(svc, logger))
	g.POST("/:id/expand", NewExpandHandler(svc, logger))

	// Create initial 2x2 batch with runs_per_pair = 2 (4 run_sets, 8 runs).
	createPayload, _ := json.Marshal(map[string]any{
		"name":          "Expandable",
		"problem_ids":   []string{p1.String(), p2.String()},
		"solver_ids":    []string{s1.String(), s2.String()},
		"runs_per_pair": 2,
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/batches", bytes.NewReader(createPayload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	require.Equal(t, http.StatusCreated, w.Code)
	var created createBatchResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &created))
	batchID := created.ID.String()

	t.Run("add 1 solver runs against all 2 existing problems and inherits runs_per_pair=2", func(t *testing.T) {
		beforeRuns := len(runRepo.items)
		beforeWakeups := notifier.wakeups
		body, _ := json.Marshal(map[string]any{
			"solver_ids": []string{s3.String()},
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+batchID+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp expandBatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, 2, resp.AddedRunSetsCount)
		assert.Equal(t, 4, resp.AddedRunsCount)
		assert.Equal(t, 2, resp.RunsPerPair)
		assert.Equal(t, 4, len(runRepo.items)-beforeRuns)
		assert.Equal(t, 1, notifier.wakeups-beforeWakeups)
	})

	t.Run("add 1 problem runs against all 3 existing solvers with custom runs_per_pair=3", func(t *testing.T) {
		beforeRuns := len(runRepo.items)
		beforeWakeups := notifier.wakeups
		body, _ := json.Marshal(map[string]any{
			"problem_ids":   []string{p3.String()},
			"runs_per_pair": 3,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+batchID+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp expandBatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, 3, resp.AddedRunSetsCount)
		assert.Equal(t, 9, resp.AddedRunsCount)
		assert.Equal(t, 3, resp.RunsPerPair)
		assert.Equal(t, 9, len(runRepo.items)-beforeRuns)
		assert.Equal(t, 1, notifier.wakeups-beforeWakeups)
	})

	t.Run("add both 1 problem and 1 solver creates full cartesian delta (4 + 3 = 7 pairs)", func(t *testing.T) {
		body, _ := json.Marshal(map[string]any{
			"problem_ids":   []string{p4.String()},
			"solver_ids":    []string{s4.String()},
			"runs_per_pair": 1,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+batchID+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp expandBatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		assert.Equal(t, 7, resp.AddedRunSetsCount)
		assert.Equal(t, 7, resp.AddedRunsCount)
	})

	t.Run("re-adding only existing pairs returns 400", func(t *testing.T) {
		body, _ := json.Marshal(map[string]any{
			"problem_ids": []string{p1.String()},
			"solver_ids":  []string{s1.String()},
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+batchID+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusBadRequest, w.Code)
	})

	t.Run("deleted run_set hole is not backfilled when adding new solver", func(t *testing.T) {
		// Delete (p1, s1) run set from mock store.
		for id, rs := range runSetRepo.items {
			if rs.ProblemID == p1 && rs.SolverID == s1 {
				delete(runSetRepo.items, id)
				break
			}
		}

		body, _ := json.Marshal(map[string]any{
			"solver_ids":    []string{s5.String()},
			"runs_per_pair": 1,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+batchID+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		require.Equal(t, http.StatusCreated, w.Code)
		var resp expandBatchResponse
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		// 4 existing problems × 1 new solver = 4 (does NOT backfill deleted p1×s1)
		assert.Equal(t, 4, resp.AddedRunSetsCount)
	})

	t.Run("unknown batch returns 404", func(t *testing.T) {
		body, _ := json.Marshal(map[string]any{
			"solver_ids": []string{s1.String()},
		})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/batches/"+uuid.New().String()+"/expand", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusNotFound, w.Code)
	})
}
