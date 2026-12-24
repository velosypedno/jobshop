package executor

import (
	"context"
	"fmt"
	"runtime"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

const (
	defaultPollInterval        = 5 * time.Second
	interruptedByRestartReason = "run interrupted by server restart"
)

type runStore interface {
	ClaimNextPending(ctx context.Context, startedAt time.Time) (domain.ClaimedRun, error)
	MarkCompleted(ctx context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error
	MarkFailed(ctx context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error
	FailByStatus(ctx context.Context, status domain.RunStatus, finishedAt time.Time, reason string) (int64, error)
}

type problemStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type solverStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
}

type solutionStore interface {
	Create(ctx context.Context, runID uuid.UUID, objectives domain.SolutionObjectives, solution core.Solution, telemetry core.Telemetry) (uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type Service struct {
	wg     sync.WaitGroup
	wakeMu sync.Mutex
	wakeCh chan struct{}

	workers      int
	pollInterval time.Duration

	runRepo      runStore
	problemRepo  problemStore
	solverRepo   solverStore
	solutionRepo solutionStore

	registry builderLookup

	logger *zap.Logger
}

func New(
	workers int,
	runRepo runStore,
	problemRepo problemStore,
	solverRepo solverStore,
	solutionRepo solutionStore,
	reg builderLookup,
	logger *zap.Logger,
) *Service {
	if workers <= 0 {
		workers = runtime.NumCPU()
		workers = max(1, workers)
	}
	if logger == nil {
		logger = zap.NewNop()
	}
	return &Service{
		workers:      workers,
		pollInterval: defaultPollInterval,
		wakeCh:       make(chan struct{}),

		runRepo:      runRepo,
		problemRepo:  problemRepo,
		solverRepo:   solverRepo,
		solutionRepo: solutionRepo,

		registry: reg,

		logger: logger,
	}
}

func (s *Service) Start(ctx context.Context) error {
	failedRunning, err := s.runRepo.FailByStatus(ctx, domain.RunStatusRunning, time.Now(), interruptedByRestartReason)
	if err != nil {
		return fmt.Errorf("executor startup recovery (fail running): %w", err)
	}
	if failedRunning > 0 {
		s.logger.Info("executor marked interrupted runs as failed on startup", zap.Int64("marked_failed", failedRunning))
	}

	for i := 0; i < s.workers; i++ {
		workerIdx := i + 1
		s.wg.Add(1)
		go func() {
			defer s.wg.Done()
			s.runWorker(ctx, workerIdx)
		}()
	}

	s.logger.Info("executor started", zap.Int("workers", s.workers))
	return nil
}

func (s *Service) WakeUp() {
	s.wakeMu.Lock()
	close(s.wakeCh)
	s.wakeCh = make(chan struct{})
	s.wakeMu.Unlock()
}

func (s *Service) wakeSignal() <-chan struct{} {
	s.wakeMu.Lock()
	ch := s.wakeCh
	s.wakeMu.Unlock()
	return ch
}

func (s *Service) Wait() {
	s.wg.Wait()
}
