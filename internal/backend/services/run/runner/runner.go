package runner

import (
	"context"
	"fmt"
	"runtime"
	"sync"
	"time"

	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

const defaultQueueBuffer = 1024

type Runner struct {
	queue    chan Task
	workers  int
	registry builderLookup
	observer Observer
	logger   *zap.Logger

	wg      sync.WaitGroup
	stopCtx context.Context
}

func New(
	workers int,
	reg builderLookup,
	observer Observer,
	logger *zap.Logger,
) *Runner {
	if workers <= 0 {
		workers = runtime.NumCPU()
		if workers < 1 {
			workers = 1
		}
	}
	if observer == nil {
		observer = NoopObserver{}
	}
	if logger == nil {
		logger = zap.NewNop()
	}
	return &Runner{
		queue:    make(chan Task, defaultQueueBuffer),
		workers:  workers,
		registry: reg,
		observer: observer,
		logger:   logger,
	}
}

func (r *Runner) Start(ctx context.Context) {
	r.stopCtx = ctx

	for i := 0; i < r.workers; i++ {
		workerIdx := i + 1
		r.wg.Add(1)
		go func() {
			defer r.wg.Done()
			r.workerLoop(ctx, workerIdx)
		}()
	}

	r.logger.Info("solver runner started", zap.Int("workers", r.workers))
}

func (r *Runner) Wait() {
	r.wg.Wait()
}

func (r *Runner) Submit(task Task) {
	select {
	case r.queue <- task:
	default:
		go func() {
			if r.stopCtx != nil {
				select {
				case r.queue <- task:
				case <-r.stopCtx.Done():
				}
			} else {
				r.queue <- task
			}
		}()
	}
}

func (r *Runner) workerLoop(ctx context.Context, workerIdx int) {
	for {
		select {
		case <-ctx.Done():
			return
		case task := <-r.queue:
			r.executeTask(ctx, workerIdx, task)
		}
	}
}

func (r *Runner) executeTask(ctx context.Context, workerIdx int, task Task) {
	if !r.observer.OnStart(ctx, task.ID, time.Now()) {
		return
	}

	failTask := func(err error) {
		r.logger.Warn("task failed", zap.Int("worker", workerIdx), zap.String("task_id", task.ID.String()), zap.Error(err))
		r.observer.OnFail(context.Background(), task.ID, time.Now(), err)
	}

	if task.Problem == nil {
		failTask(fmt.Errorf("task has nil problem"))
		return
	}

	builder, ok := r.registry.Get(task.Solver.Meta)
	if !ok {
		failTask(fmt.Errorf("solver builder %s is not registered", task.Solver.Meta))
		return
	}

	concreteSolver, err := builder.Build(task.Solver.Name, task.Solver.Params)
	if err != nil {
		failTask(fmt.Errorf("failed to build solver %s: %w", task.Solver.Meta, err))
		return
	}

	solveRes, elapsed, solveErr := solveSafely(concreteSolver, task.Problem)
	if solveErr != nil {
		failTask(solveErr)
		return
	}

	makespan := solveRes.Solution.GetPeriod().Duration
	utilization := 0.0
	if makespan > 0 {
		utilization = solveRes.Solution.GerUtilizationLevel()
	}

	r.observer.OnComplete(context.Background(), Result{
		TaskID:      task.ID,
		FinishedAt:  time.Now(),
		RuntimeMs:   elapsed.Milliseconds(),
		Solution:    solveRes.Solution,
		Telemetry:   solveRes.Telemetry,
		Makespan:    makespan,
		Utilization: utilization,
	})
}

func solveSafely(s core.Solver, p *core.Problem) (res core.SolveResult, elapsed time.Duration, err error) {
	start := time.Now()
	defer func() {
		elapsed = time.Since(start)
		if rec := recover(); rec != nil {
			err = fmt.Errorf("solver panicked: %v", rec)
		}
	}()
	return s.Solve(p), 0, nil
}
