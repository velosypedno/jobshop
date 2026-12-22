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
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type memRunRepo struct {
	mu   sync.Mutex
	runs map[uuid.UUID]domain.Run
}

func (m *memRunRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Run, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok {
		return domain.Run{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *memRunRepo) List(_ context.Context, _ domain.RunFilter) ([]domain.Run, int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]domain.Run, 0, len(m.runs))
	for _, r := range m.runs {
		out = append(out, r)
	}
	return out, len(out), nil
}

func (m *memRunRepo) Delete(_ context.Context, id uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.runs, id)
	return nil
}

func (m *memRunRepo) MarkRunning(_ context.Context, id uuid.UUID, startedAt time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok || r.Status != domain.RunStatusPending {
		return false, nil
	}
	r.Status = domain.RunStatusRunning
	r.StartedAt = &startedAt
	m.runs[id] = r
	return true, nil
}

func (m *memRunRepo) MarkCompleted(_ context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = domain.RunStatusCompleted
	r.FinishedAt = &finishedAt
	r.RuntimeMs = &runtimeMs
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) MarkFailed(_ context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = domain.RunStatusFailed
	r.FinishedAt = &finishedAt
	r.ErrorMessage = &errMsg
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) FailByStatus(_ context.Context, status domain.RunStatus, finishedAt time.Time, reason string) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var failed int64
	for id, r := range m.runs {
		if r.Status == status {
			r.Status = domain.RunStatusFailed
			r.FinishedAt = &finishedAt
			msg := reason
			r.ErrorMessage = &msg
			m.runs[id] = r
			failed++
		}
	}
	return failed, nil
}

func (m *memRunRepo) ListIDsByStatus(_ context.Context, status domain.RunStatus) ([]uuid.UUID, error) {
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
	problems map[uuid.UUID]domain.Problem
}

func (m *memProblemRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Problem, error) {
	p, ok := m.problems[id]
	if !ok {
		return domain.Problem{}, sql.ErrNoRows
	}
	return p, nil
}

type memSolverRepo struct {
	solvers map[uuid.UUID]domain.Solver
}

func (m *memSolverRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Solver, error) {
	s, ok := m.solvers[id]
	if !ok {
		return domain.Solver{}, sql.ErrNoRows
	}
	return s, nil
}

type memSolutionRepo struct {
	mu        sync.Mutex
	solutions map[uuid.UUID][]domain.Solution
}

func (m *memSolutionRepo) Create(_ context.Context, runID uuid.UUID, objectives domain.SolutionObjectives, solution core.Solution, telemetry core.Telemetry) (uuid.UUID, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := uuid.New()
	raw, err := codec.EncodeSolution(solution)
	if err != nil {
		return uuid.Nil, err
	}
	m.solutions[runID] = append(m.solutions[runID], domain.Solution{
		ID:         id,
		RunID:      runID,
		CreatedAt:  time.Now(),
		Objectives: objectives,
		Schedule:   raw,
		Telemetry:  telemetry,
	})
	return id, nil
}

func (m *memSolutionRepo) GetByID(_ context.Context, id uuid.UUID) (domain.Solution, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, list := range m.solutions {
		for _, s := range list {
			if s.ID == id {
				return s, nil
			}
		}
	}
	return domain.Solution{}, sql.ErrNoRows
}

func (m *memSolutionRepo) GetByRunID(_ context.Context, runID uuid.UUID) (domain.Solution, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	list := m.solutions[runID]
	if len(list) == 0 {
		return domain.Solution{}, sql.ErrNoRows
	}
	return list[0], nil
}

func TestServiceRecoversAndPersistsSubmittedRuns(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	runSetID := uuid.New()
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
		runs: map[uuid.UUID]domain.Run{
			staleRunningID: {ID: staleRunningID, RunSetID: runSetID, RunIndex: 1, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusRunning},
			pendingID:      {ID: pendingID, RunSetID: runSetID, RunIndex: 2, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusPending},
			submittedID:    {ID: submittedID, RunSetID: runSetID, RunIndex: 3, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusPending},
		},
	}
	problemRepo := &memProblemRepo{
		problems: map[uuid.UUID]domain.Problem{
			probID: {ID: probID, Problem: problem},
		},
	}
	solverRepo := &memSolverRepo{
		solvers: map[uuid.UUID]domain.Solver{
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
	solutionRepo := &memSolutionRepo{solutions: make(map[uuid.UUID][]domain.Solution)}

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
		return r1.Status == domain.RunStatusCompleted && r2.Status == domain.RunStatusCompleted
	}, 3*time.Second, 20*time.Millisecond)

	stale, err := runRepo.GetByID(ctx, staleRunningID)
	require.NoError(t, err)
	assert.Equal(t, domain.RunStatusFailed, stale.Status)
	require.NotNil(t, stale.ErrorMessage)

	solutionRepo.mu.Lock()
	sols := solutionRepo.solutions[submittedID]
	solutionRepo.mu.Unlock()
	require.Len(t, sols, 1)
	assert.Equal(t, float64(600), sols[0].Objectives.MakespanSeconds)
	assert.InDelta(t, 1.0, sols[0].Objectives.Utilization, 1e-6)

	cancel()
	svc.Wait()
}
