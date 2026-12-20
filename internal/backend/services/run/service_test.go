package run

import (
	"context"
	"database/sql"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"github.com/velosypedno/jobshop/internal/backend/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type memRunRepo struct {
	mu   sync.Mutex
	runs map[uuid.UUID]runrepo.Record
}

func (m *memRunRepo) GetByID(_ context.Context, id uuid.UUID) (runrepo.Record, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok {
		return runrepo.Record{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *memRunRepo) MarkRunning(_ context.Context, id uuid.UUID, startedAt time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok || r.Status != runrepo.StatusPending {
		return false, nil
	}
	r.Status = runrepo.StatusRunning
	r.StartedAt = &startedAt
	m.runs[id] = r
	return true, nil
}

func (m *memRunRepo) MarkCompleted(_ context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = runrepo.StatusCompleted
	r.FinishedAt = &finishedAt
	r.RuntimeMs = &runtimeMs
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) MarkFailed(_ context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = runrepo.StatusFailed
	r.FinishedAt = &finishedAt
	r.ErrorMessage = &errMsg
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) FailByStatus(_ context.Context, status runrepo.Status, finishedAt time.Time, reason string) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var failed int64
	for id, r := range m.runs {
		if r.Status == status {
			r.Status = runrepo.StatusFailed
			r.FinishedAt = &finishedAt
			msg := reason
			r.ErrorMessage = &msg
			m.runs[id] = r
			failed++
		}
	}
	return failed, nil
}

func (m *memRunRepo) ListIDsByStatus(_ context.Context, status runrepo.Status) ([]uuid.UUID, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var ids []uuid.UUID
	for id, r := range m.runs {
		if r.Status == status {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

type memProblemRepo struct {
	problems map[uuid.UUID]problemrepo.Record
}

func (m *memProblemRepo) GetByID(_ context.Context, id uuid.UUID) (problemrepo.Record, error) {
	p, ok := m.problems[id]
	if !ok {
		return problemrepo.Record{}, sql.ErrNoRows
	}
	return p, nil
}

type memSolverRepo struct {
	solvers map[uuid.UUID]solverrepo.Record
}

func (m *memSolverRepo) GetByID(_ context.Context, id uuid.UUID) (solverrepo.Record, error) {
	s, ok := m.solvers[id]
	if !ok {
		return solverrepo.Record{}, sql.ErrNoRows
	}
	return s, nil
}

type memSolutionRepo struct {
	mu        sync.Mutex
	solutions map[uuid.UUID][]solutionrepo.Record
}

func (m *memSolutionRepo) Create(_ context.Context, runID uuid.UUID, objectives solutionrepo.Objectives, solution core.Solution) (uuid.UUID, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := uuid.New()
	raw, err := solution.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}
	m.solutions[runID] = append(m.solutions[runID], solutionrepo.Record{
		ID:         id,
		RunID:      runID,
		CreatedAt:  time.Now(),
		Objectives: objectives,
		Schedule:   raw,
	})
	return id, nil
}

func TestServiceRecoversAndPersistsSubmittedRuns(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	staleRunningID := uuid.New()
	pendingID := uuid.New()
	submittedID := uuid.New()

	problem := core.Problem{
		Machines: []*core.Machine{
			{ID: 0, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   0,
				Name: "Part A",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", MachineType: 1, ProcessingTime: 10 * time.Minute},
				},
			},
		},
	}

	runRepo := &memRunRepo{
		runs: map[uuid.UUID]runrepo.Record{
			staleRunningID: {ID: staleRunningID, ProblemID: probID, SolverID: solverID, Status: runrepo.StatusRunning},
			pendingID:      {ID: pendingID, ProblemID: probID, SolverID: solverID, Status: runrepo.StatusPending},
			submittedID:    {ID: submittedID, ProblemID: probID, SolverID: solverID, Status: runrepo.StatusPending},
		},
	}
	problemRepo := &memProblemRepo{
		problems: map[uuid.UUID]problemrepo.Record{
			probID: {ID: probID, Problem: problem},
		},
	}
	solverRepo := &memSolverRepo{
		solvers: map[uuid.UUID]solverrepo.Record{
			solverID: {
				ID:      solverID,
				Name:    "Baseline Random",
				Family:  string(core.SolverFamilyRandom),
				Subtype: "default",
				Version: "2026.12.17.1",
				Params:  json.RawMessage(`{}`),
			},
		},
	}
	solutionRepo := &memSolutionRepo{solutions: make(map[uuid.UUID][]solutionrepo.Record)}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	svc := New(2, runRepo, problemRepo, solverRepo, solutionRepo, reg, zap.NewNop())
	require.NoError(t, svc.Start(ctx))

	svc.Submit(runner.Task{
		ID:      submittedID,
		Problem: &problem,
		Solver: runner.SolverSpec{
			Meta: core.SolverMeta{
				Family:  core.SolverFamilyRandom,
				Subtype: "default",
				Version: "2026.12.17.1",
			},
			Name:   "Baseline Random",
			Params: json.RawMessage(`{}`),
		},
	})

	require.Eventually(t, func() bool {
		r1, _ := runRepo.GetByID(ctx, pendingID)
		r2, _ := runRepo.GetByID(ctx, submittedID)
		return r1.Status == runrepo.StatusCompleted && r2.Status == runrepo.StatusCompleted
	}, 3*time.Second, 20*time.Millisecond)

	stale, err := runRepo.GetByID(ctx, staleRunningID)
	require.NoError(t, err)
	assert.Equal(t, runrepo.StatusFailed, stale.Status)
	require.NotNil(t, stale.ErrorMessage)

	solutionRepo.mu.Lock()
	sols := solutionRepo.solutions[submittedID]
	solutionRepo.mu.Unlock()
	require.Len(t, sols, 1)
	assert.Equal(t, float64(600), sols[0].Objectives.MakespanSeconds)
	assert.Equal(t, "10m", sols[0].Objectives.MakespanDisplay)
	assert.InDelta(t, 1.0, sols[0].Objectives.Utilization, 1e-6)

	cancel()
	svc.Wait()
}
