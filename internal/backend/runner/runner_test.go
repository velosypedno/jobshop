package runner

import (
	"context"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type recordingObserver struct {
	mu        sync.Mutex
	skipIDs   map[uuid.UUID]bool
	started   []uuid.UUID
	completed map[uuid.UUID]Result
	failed    map[uuid.UUID]error
}

func newRecordingObserver() *recordingObserver {
	return &recordingObserver{
		skipIDs:   make(map[uuid.UUID]bool),
		completed: make(map[uuid.UUID]Result),
		failed:    make(map[uuid.UUID]error),
	}
}

func (o *recordingObserver) OnStart(_ context.Context, taskID uuid.UUID, _ time.Time) bool {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.skipIDs[taskID] {
		return false
	}
	o.started = append(o.started, taskID)
	return true
}

func (o *recordingObserver) OnComplete(_ context.Context, res Result) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.completed[res.TaskID] = res
}

func (o *recordingObserver) OnFail(_ context.Context, taskID uuid.UUID, _ time.Time, err error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.failed[taskID] = err
}

func TestRunnerExecutesTasksAndRespectsObserver(t *testing.T) {
	reg, err := registry.Default()
	require.NoError(t, err)

	problem := &core.Problem{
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

	validSpec := SolverSpec{
		Meta: core.SolverMeta{
			Family:  core.SolverFamilyRandom,
			Subtype: "default",
			Version: "2026.12.17.1",
		},
		Name:   "Baseline Random",
		Params: json.RawMessage(`{}`),
	}
	unknownSpec := SolverSpec{
		Meta: core.SolverMeta{
			Family:  core.SolverFamilyGreedy,
			Subtype: "missing",
			Version: "2025.01.01.1",
		},
		Name:   "Missing",
		Params: json.RawMessage(`{}`),
	}

	okID := uuid.New()
	failID := uuid.New()
	skippedID := uuid.New()

	obs := newRecordingObserver()
	obs.skipIDs[skippedID] = true

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	r := New(2, reg, obs, zap.NewNop())
	r.Start(ctx)

	r.Submit(Task{ID: okID, Problem: problem, Solver: validSpec})
	r.Submit(Task{ID: failID, Problem: problem, Solver: unknownSpec})
	r.Submit(Task{ID: skippedID, Problem: problem, Solver: validSpec})

	require.Eventually(t, func() bool {
		obs.mu.Lock()
		defer obs.mu.Unlock()
		_, hasOK := obs.completed[okID]
		_, hasFail := obs.failed[failID]
		return hasOK && hasFail
	}, 3*time.Second, 20*time.Millisecond)

	cancel()
	r.Wait()

	obs.mu.Lock()
	defer obs.mu.Unlock()

	res, ok := obs.completed[okID]
	require.True(t, ok)
	assert.Equal(t, 10*time.Minute, res.Report.SolutionMetrics.MakeSpan)
	assert.InDelta(t, 1.0, res.Report.SolutionMetrics.UtilizationLevel, 1e-6)

	assert.Error(t, obs.failed[failID])
	assert.NotContains(t, obs.completed, skippedID)
	assert.NotContains(t, obs.failed, skippedID)
}
