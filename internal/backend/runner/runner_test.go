package runner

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
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type memRunRepo struct {
	mu   sync.Mutex
	runs map[uuid.UUID]repos.RunRecord
}

func (m *memRunRepo) GetByID(_ context.Context, id uuid.UUID) (repos.RunRecord, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok {
		return repos.RunRecord{}, sql.ErrNoRows
	}
	return r, nil
}

func (m *memRunRepo) MarkRunning(_ context.Context, id uuid.UUID, startedAt time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	if !ok || r.Status != repos.RunStatusPending {
		return false, nil
	}
	r.Status = repos.RunStatusRunning
	r.StartedAt = &startedAt
	m.runs[id] = r
	return true, nil
}

func (m *memRunRepo) MarkCompleted(_ context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = repos.RunStatusCompleted
	r.FinishedAt = &finishedAt
	r.RuntimeMs = &runtimeMs
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) MarkFailed(_ context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r := m.runs[id]
	r.Status = repos.RunStatusFailed
	r.FinishedAt = &finishedAt
	r.ErrorMessage = &errMsg
	m.runs[id] = r
	return nil
}

func (m *memRunRepo) RecoverOnStartup(_ context.Context) ([]uuid.UUID, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var pending []uuid.UUID
	var failed int64
	now := time.Now()
	msg := "run interrupted by server restart"
	for id, r := range m.runs {
		if r.Status == repos.RunStatusRunning {
			r.Status = repos.RunStatusFailed
			r.FinishedAt = &now
			r.ErrorMessage = &msg
			m.runs[id] = r
			failed++
		} else if r.Status == repos.RunStatusPending {
			pending = append(pending, id)
		}
	}
	return pending, failed, nil
}

type memProblemRepo struct {
	problems map[uuid.UUID]repos.ProblemRecord
}

func (m *memProblemRepo) GetByID(_ context.Context, id uuid.UUID) (repos.ProblemRecord, error) {
	p, ok := m.problems[id]
	if !ok {
		return repos.ProblemRecord{}, sql.ErrNoRows
	}
	return p, nil
}

type memSolverRepo struct {
	solvers map[uuid.UUID]repos.SolverRecord
}

func (m *memSolverRepo) GetByID(_ context.Context, id uuid.UUID) (repos.SolverRecord, error) {
	s, ok := m.solvers[id]
	if !ok {
		return repos.SolverRecord{}, sql.ErrNoRows
	}
	return s, nil
}

type memSolutionRepo struct {
	mu        sync.Mutex
	solutions map[uuid.UUID][]repos.SolutionRecord
}

func (m *memSolutionRepo) Create(_ context.Context, runID uuid.UUID, objectives repos.SolutionObjectives, solution core.Solution) (uuid.UUID, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := uuid.New()
	raw, err := solution.ToJSON()
	if err != nil {
		return uuid.Nil, err
	}
	m.solutions[runID] = append(m.solutions[runID], repos.SolutionRecord{
		ID:         id,
		RunID:      runID,
		CreatedAt:  time.Now(),
		Objectives: objectives,
		Schedule:   raw,
	})
	return id, nil
}

func TestRunnerExecutesQueuedAndRecoveredRuns(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	staleRunningID := uuid.New()
	pendingID := uuid.New()
	enqueuedID := uuid.New()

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
		runs: map[uuid.UUID]repos.RunRecord{
			staleRunningID: {ID: staleRunningID, ProblemID: probID, SolverID: solverID, Status: repos.RunStatusRunning},
			pendingID:      {ID: pendingID, ProblemID: probID, SolverID: solverID, Status: repos.RunStatusPending},
			enqueuedID:     {ID: enqueuedID, ProblemID: probID, SolverID: solverID, Status: repos.RunStatusPending},
		},
	}
	problemRepo := &memProblemRepo{
		problems: map[uuid.UUID]repos.ProblemRecord{
			probID: {ID: probID, Problem: problem},
		},
	}
	solverRepo := &memSolverRepo{
		solvers: map[uuid.UUID]repos.SolverRecord{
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
	solutionRepo := &memSolutionRepo{solutions: make(map[uuid.UUID][]repos.SolutionRecord)}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	r := New(2, runRepo, problemRepo, solverRepo, solutionRepo, reg, zap.NewNop())
	require.NoError(t, r.Start(ctx))

	r.Enqueue(enqueuedID)

	require.Eventually(t, func() bool {
		r1, _ := runRepo.GetByID(ctx, pendingID)
		r2, _ := runRepo.GetByID(ctx, enqueuedID)
		return r1.Status == repos.RunStatusCompleted && r2.Status == repos.RunStatusCompleted
	}, 3*time.Second, 20*time.Millisecond)

	stale, err := runRepo.GetByID(ctx, staleRunningID)
	require.NoError(t, err)
	assert.Equal(t, repos.RunStatusFailed, stale.Status)
	require.NotNil(t, stale.ErrorMessage)

	solutionRepo.mu.Lock()
	sols := solutionRepo.solutions[enqueuedID]
	solutionRepo.mu.Unlock()
	require.Len(t, sols, 1)
	assert.Equal(t, float64(600), sols[0].Objectives.MakespanSeconds)
	assert.Equal(t, "10m", sols[0].Objectives.MakespanDisplay)
	assert.InDelta(t, 1.0, sols[0].Objectives.Utilization, 1e-6)

	cancel()
	r.Wait()
}
