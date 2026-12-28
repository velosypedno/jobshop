package executor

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
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type memRunRepo struct {
	mu    sync.Mutex
	order []uuid.UUID
	runs  map[uuid.UUID]domain.Run
}

func newMemRunRepo() *memRunRepo {
	return &memRunRepo{runs: make(map[uuid.UUID]domain.Run)}
}

func (m *memRunRepo) add(r domain.Run) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.order = append(m.order, r.ID)
	m.runs[r.ID] = r
}

func (m *memRunRepo) get(id uuid.UUID) (domain.Run, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.runs[id]
	return r, ok
}

func (m *memRunRepo) ClaimNextPending(_ context.Context, startedAt time.Time) (domain.ClaimedRun, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, id := range m.order {
		r := m.runs[id]
		if r.Status == domain.RunStatusPending {
			r.Status = domain.RunStatusRunning
			r.StartedAt = &startedAt
			r.ErrorMessage = nil
			m.runs[id] = r
			return domain.ClaimedRun{
				RunID:     r.ID,
				ProblemID: r.ProblemID,
				SolverID:  r.SolverID,
			}, nil
		}
	}
	return domain.ClaimedRun{}, sql.ErrNoRows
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

func TestExecutorRecoversStartupAndWakesOnNewPendingRuns(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	solverID := uuid.New()
	runSetID := uuid.New()
	staleRunningID := uuid.New()
	startupPendingID := uuid.New()
	laterPendingID := uuid.New()

	problem := core.Problem{
		Machines: []*core.Machine{
			{ID: 0, Type: 1, Name: "CNC-1"},
		},
		Jobs: []*core.Job{
			{
				ID:   0,
				Name: "Part A",
				Ops: map[core.OpID]*core.Operation{
					0: {ID: 0, Name: "Cut", Modes: []core.ProcessingOption{{MachineType: 1, ProcessingTime: 10 * time.Minute}}},
				},
			},
		},
	}

	runRepo := newMemRunRepo()
	runRepo.add(domain.Run{ID: staleRunningID, RunSetID: runSetID, RunIndex: 1, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusRunning})
	runRepo.add(domain.Run{ID: startupPendingID, RunSetID: runSetID, RunIndex: 2, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusPending})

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

	// Wait for startup pending run to finish.
	require.Eventually(t, func() bool {
		r, _ := runRepo.get(startupPendingID)
		return r.Status == domain.RunStatusCompleted
	}, 3*time.Second, 20*time.Millisecond)

	// Insert a new pending run after workers went idle and wake them up immediately.
	runRepo.add(domain.Run{ID: laterPendingID, RunSetID: runSetID, RunIndex: 3, ProblemID: probID, SolverID: solverID, Status: domain.RunStatusPending})
	svc.WakeUp()

	require.Eventually(t, func() bool {
		r, _ := runRepo.get(laterPendingID)
		return r.Status == domain.RunStatusCompleted
	}, 2*time.Second, 20*time.Millisecond)

	cancel()
	svc.Wait()

	stale, _ := runRepo.get(staleRunningID)
	assert.Equal(t, domain.RunStatusFailed, stale.Status)
	require.NotNil(t, stale.ErrorMessage)

	solutionRepo.mu.Lock()
	sols := solutionRepo.solutions[laterPendingID]
	solutionRepo.mu.Unlock()
	require.Len(t, sols, 1)
	assert.Equal(t, float64(600), sols[0].Objectives.MakespanSeconds)
	assert.InDelta(t, 1.0, sols[0].Objectives.Utilization, 1e-6)
}

func TestExecutorMarksFailedOnMissingProblemOrUnknownBuilder(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	probID := uuid.New()
	missingProbID := uuid.New()
	unknownSolverID := uuid.New()
	validSolverID := uuid.New()

	unknownBuilderRunID := uuid.New()
	missingProbRunID := uuid.New()

	runRepo := newMemRunRepo()
	runRepo.add(domain.Run{ID: unknownBuilderRunID, ProblemID: probID, SolverID: unknownSolverID, Status: domain.RunStatusPending})
	runRepo.add(domain.Run{ID: missingProbRunID, ProblemID: missingProbID, SolverID: validSolverID, Status: domain.RunStatusPending})

	problemRepo := &memProblemRepo{
		problems: map[uuid.UUID]domain.Problem{
			probID: {ID: probID},
		},
	}
	solverRepo := &memSolverRepo{
		solvers: map[uuid.UUID]domain.Solver{
			unknownSolverID: {ID: unknownSolverID, Name: "Missing", Family: string(core.SolverFamilyGreedy), Subtype: "missing", Version: "2025.01.01.1"},
			validSolverID:   {ID: validSolverID, Name: "Random", Family: string(core.SolverFamilyRandom), Subtype: "default", Version: "2026.12.17.1"},
		},
	}
	solutionRepo := &memSolutionRepo{solutions: make(map[uuid.UUID][]domain.Solution)}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	svc := New(2, runRepo, problemRepo, solverRepo, solutionRepo, reg, zap.NewNop())
	require.NoError(t, svc.Start(ctx))

	require.Eventually(t, func() bool {
		r1, _ := runRepo.get(unknownBuilderRunID)
		r2, _ := runRepo.get(missingProbRunID)
		return r1.Status == domain.RunStatusFailed && r2.Status == domain.RunStatusFailed
	}, 3*time.Second, 20*time.Millisecond)

	cancel()
	svc.Wait()

	r1, _ := runRepo.get(unknownBuilderRunID)
	require.NotNil(t, r1.ErrorMessage)
	assert.Contains(t, *r1.ErrorMessage, "not registered")

	r2, _ := runRepo.get(missingProbRunID)
	require.NotNil(t, r2.ErrorMessage)
	assert.Contains(t, *r2.ErrorMessage, "failed to load problem")
}
