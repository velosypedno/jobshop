package runner

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"runtime"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"github.com/velosypedno/jobshop/internal/dag/engine"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

const interruptedByRestartReason = "run interrupted by server restart"

type runStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (runrepo.Record, error)
	MarkRunning(ctx context.Context, id uuid.UUID, startedAt time.Time) (bool, error)
	MarkCompleted(ctx context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error
	MarkFailed(ctx context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error
	FailByStatus(ctx context.Context, status runrepo.Status, finishedAt time.Time, reason string) (int64, error)
	ListIDsByStatus(ctx context.Context, status runrepo.Status) ([]uuid.UUID, error)
}

type problemStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (problemrepo.Record, error)
}

type solverStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (solverrepo.Record, error)
}

type solutionStore interface {
	Create(ctx context.Context, runID uuid.UUID, objectives solutionrepo.Objectives, solution core.Solution) (uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

const defaultQueueBuffer = 1024

type Runner struct {
	queue        chan uuid.UUID
	workers      int
	runRepo      runStore
	problemRepo  problemStore
	solverRepo   solverStore
	solutionRepo solutionStore
	registry     builderLookup
	logger       *zap.Logger

	wg      sync.WaitGroup
	stopCtx context.Context
}

func New(
	workers int,
	runRepo runStore,
	problemRepo problemStore,
	solverRepo solverStore,
	solutionRepo solutionStore,
	reg builderLookup,
	logger *zap.Logger,
) *Runner {
	if workers <= 0 {
		workers = runtime.NumCPU()
		if workers < 1 {
			workers = 1
		}
	}
	return &Runner{
		queue:        make(chan uuid.UUID, defaultQueueBuffer),
		workers:      workers,
		runRepo:      runRepo,
		problemRepo:  problemRepo,
		solverRepo:   solverRepo,
		solutionRepo: solutionRepo,
		registry:     reg,
		logger:       logger,
	}
}

func (r *Runner) Start(ctx context.Context) error {
	r.stopCtx = ctx

	failedRunning, err := r.runRepo.FailByStatus(ctx, runrepo.StatusRunning, time.Now(), interruptedByRestartReason)
	if err != nil {
		return fmt.Errorf("runner startup recovery (fail running): %w", err)
	}
	pendingIDs, err := r.runRepo.ListIDsByStatus(ctx, runrepo.StatusPending)
	if err != nil {
		return fmt.Errorf("runner startup recovery (list pending): %w", err)
	}
	if failedRunning > 0 || len(pendingIDs) > 0 {
		r.logger.Info(
			"runner recovered runs on startup",
			zap.Int64("marked_failed", failedRunning),
			zap.Int("requeued_pending", len(pendingIDs)),
		)
	}

	for i := 0; i < r.workers; i++ {
		workerIdx := i + 1
		r.wg.Add(1)
		go func() {
			defer r.wg.Done()
			r.workerLoop(ctx, workerIdx)
		}()
	}

	for _, id := range pendingIDs {
		r.Enqueue(id)
	}

	r.logger.Info("solver runner started", zap.Int("workers", r.workers))
	return nil
}

func (r *Runner) Wait() {
	r.wg.Wait()
}

func (r *Runner) Enqueue(runID uuid.UUID) {
	select {
	case r.queue <- runID:
	default:
		go func() {
			if r.stopCtx != nil {
				select {
				case r.queue <- runID:
				case <-r.stopCtx.Done():
				}
			} else {
				r.queue <- runID
			}
		}()
	}
}

func (r *Runner) workerLoop(ctx context.Context, workerIdx int) {
	for {
		select {
		case <-ctx.Done():
			return
		case runID := <-r.queue:
			r.executeRun(ctx, workerIdx, runID)
		}
	}
}

func (r *Runner) executeRun(ctx context.Context, workerIdx int, runID uuid.UUID) {
	startedAt := time.Now()
	claimed, err := r.runRepo.MarkRunning(ctx, runID, startedAt)
	if err != nil {
		r.logger.Error("runner failed to mark run running", zap.String("run_id", runID.String()), zap.Error(err))
		return
	}
	if !claimed {
		return
	}

	runRec, err := r.runRepo.GetByID(ctx, runID)
	if errors.Is(err, sql.ErrNoRows) {
		r.logger.Debug("skipping deleted run", zap.String("run_id", runID.String()))
		return
	}
	if err != nil {
		r.logger.Error("runner failed to load run", zap.String("run_id", runID.String()), zap.Error(err))
		return
	}

	failRun := func(errMsg string) {
		r.logger.Warn("run failed", zap.Int("worker", workerIdx), zap.String("run_id", runID.String()), zap.String("reason", errMsg))
		if markErr := r.runRepo.MarkFailed(context.Background(), runID, time.Now(), errMsg); markErr != nil {
			r.logger.Error("runner failed to mark run failed", zap.String("run_id", runID.String()), zap.Error(markErr))
		}
	}

	problemRec, err := r.problemRepo.GetByID(ctx, runRec.ProblemID)
	if err != nil {
		failRun(fmt.Sprintf("failed to load problem %s: %v", runRec.ProblemID, err))
		return
	}

	solverRec, err := r.solverRepo.GetByID(ctx, runRec.SolverID)
	if err != nil {
		failRun(fmt.Sprintf("failed to load solver %s: %v", runRec.SolverID, err))
		return
	}

	key := core.SolverMeta{
		Family:  core.SolverFamily(solverRec.Family),
		Subtype: solverRec.Subtype,
		Version: solverRec.Version,
	}
	builder, ok := r.registry.Get(key)
	if !ok {
		failRun(fmt.Sprintf("solver builder %s is not registered", key))
		return
	}

	concreteSolver, err := builder.Build(solverRec.Name, solverRec.Params)
	if err != nil {
		failRun(fmt.Sprintf("failed to build solver %s: %v", key, err))
		return
	}

	report, solveErr := runEngineSafely(concreteSolver, &problemRec.Problem)
	if solveErr != nil {
		failRun(solveErr.Error())
		return
	}

	objectives := solutionrepo.Objectives{
		MakespanSeconds: report.SolutionMetrics.MakeSpan.Seconds(),
		MakespanDisplay: formatDurationDisplay(report.SolutionMetrics.MakeSpan),
		Utilization:     report.SolutionMetrics.UtilizationLevel,
	}

	if _, err := r.solutionRepo.Create(context.Background(), runID, objectives, *report.Solution); err != nil {
		failRun(fmt.Sprintf("failed to save solution: %v", err))
		return
	}

	finishedAt := time.Now()
	runtimeMs := report.SolverMetrics.SchedulingTime.Milliseconds()
	if err := r.runRepo.MarkCompleted(context.Background(), runID, finishedAt, runtimeMs); err != nil {
		r.logger.Error("runner failed to mark run completed", zap.String("run_id", runID.String()), zap.Error(err))
	}
}

func runEngineSafely(s core.Solver, p *core.Problem) (rep engine.Report, err error) {
	defer func() {
		if rec := recover(); rec != nil {
			err = fmt.Errorf("solver panicked: %v", rec)
		}
	}()
	return engine.New(s).Solve(p)
}

func formatDurationDisplay(d time.Duration) string {
	if d <= 0 {
		return "0s"
	}
	totalSec := int64(d.Seconds())
	h := totalSec / 3600
	m := (totalSec % 3600) / 60
	s := totalSec % 60

	if h > 0 {
		if s > 0 {
			return fmt.Sprintf("%dh %dm %ds", h, m, s)
		}
		if m > 0 {
			return fmt.Sprintf("%dh %dm", h, m)
		}
		return fmt.Sprintf("%dh", h)
	}
	if m > 0 {
		if s > 0 {
			return fmt.Sprintf("%dm %ds", m, s)
		}
		return fmt.Sprintf("%dm", m)
	}
	return fmt.Sprintf("%ds", s)
}
