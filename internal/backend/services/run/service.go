package run

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

const interruptedByRestartReason = "run interrupted by server restart"

type runStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Run, error)
	List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error)
	Delete(ctx context.Context, id uuid.UUID) error
	MarkRunning(ctx context.Context, id uuid.UUID, startedAt time.Time) (bool, error)
	MarkCompleted(ctx context.Context, id uuid.UUID, finishedAt time.Time, runtimeMs int64) error
	MarkFailed(ctx context.Context, id uuid.UUID, finishedAt time.Time, errMsg string) error
	FailByStatus(ctx context.Context, status domain.RunStatus, finishedAt time.Time, reason string) (int64, error)
	ListIDsByStatus(ctx context.Context, status domain.RunStatus) ([]uuid.UUID, error)
}

type problemStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type solverStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
}

type solutionStore interface {
	Create(ctx context.Context, runID uuid.UUID, objectives domain.SolutionObjectives, solution core.Solution, telemetry json.RawMessage) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solution, error)
	GetByRunID(ctx context.Context, runID uuid.UUID) (domain.Solution, error)
}

type RunDetail struct {
	Run      domain.Run
	Solution *domain.Solution
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type Service struct {
	runner       *runner.Runner
	runRepo      runStore
	problemRepo  problemStore
	solverRepo   solverStore
	solutionRepo solutionStore
	logger       *zap.Logger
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
	if logger == nil {
		logger = zap.NewNop()
	}
	s := &Service{
		runRepo:      runRepo,
		problemRepo:  problemRepo,
		solverRepo:   solverRepo,
		solutionRepo: solutionRepo,
		logger:       logger,
	}
	s.runner = runner.New(workers, reg, s, logger)
	return s
}

func (s *Service) Start(ctx context.Context) error {
	failedRunning, err := s.runRepo.FailByStatus(ctx, domain.RunStatusRunning, time.Now(), interruptedByRestartReason)
	if err != nil {
		return fmt.Errorf("run service startup recovery (fail running): %w", err)
	}
	pendingIDs, err := s.runRepo.ListIDsByStatus(ctx, domain.RunStatusPending)
	if err != nil {
		return fmt.Errorf("run service startup recovery (list pending): %w", err)
	}

	s.runner.Start(ctx)

	requeued := s.requeuePending(ctx, pendingIDs)
	if failedRunning > 0 || requeued > 0 {
		s.logger.Info(
			"run service recovered runs on startup",
			zap.Int64("marked_failed", failedRunning),
			zap.Int("requeued_pending", requeued),
		)
	}
	return nil
}

func (s *Service) Submit(task runner.Task) {
	s.runner.Submit(task)
}

func (s *Service) Wait() {
	s.runner.Wait()
}

func (s *Service) List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error) {
	return s.runRepo.List(ctx, filter)
}

func (s *Service) GetDetail(ctx context.Context, id uuid.UUID) (RunDetail, error) {
	rec, err := s.runRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return RunDetail{}, domain.ErrNotFound
	}
	if err != nil {
		return RunDetail{}, err
	}

	var solPtr *domain.Solution
	solRec, err := s.solutionRepo.GetByRunID(ctx, id)
	if err == nil {
		solPtr = &solRec
	} else if !errors.Is(err, sql.ErrNoRows) {
		return RunDetail{}, fmt.Errorf("load run solution: %w", err)
	}

	return RunDetail{
		Run:      rec,
		Solution: solPtr,
	}, nil
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.runRepo.Delete(ctx, id)
}

func (s *Service) GetSolution(ctx context.Context, id uuid.UUID) (domain.Solution, error) {
	rec, err := s.solutionRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Solution{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.Solution{}, err
	}
	return rec, nil
}

func (s *Service) OnStart(ctx context.Context, taskID uuid.UUID, startedAt time.Time) bool {
	claimed, err := s.runRepo.MarkRunning(ctx, taskID, startedAt)
	if err != nil {
		s.logger.Error("failed to mark run running", zap.String("run_id", taskID.String()), zap.Error(err))
		return false
	}
	return claimed
}

func (s *Service) OnComplete(ctx context.Context, res runner.Result) {
	objectives := domain.SolutionObjectives{
		MakespanSeconds: res.Report.SolutionMetrics.MakeSpan.Seconds(),
		Utilization:     res.Report.SolutionMetrics.UtilizationLevel,
	}

	var telemetryBytes json.RawMessage
	if res.Report.Telemetry != nil {
		encoded, err := json.Marshal(res.Report.Telemetry)
		if err != nil {
			s.logger.Warn("failed to marshal solver telemetry", zap.String("run_id", res.TaskID.String()), zap.Error(err))
		} else {
			telemetryBytes = json.RawMessage(encoded)
		}
	}

	if _, err := s.solutionRepo.Create(ctx, res.TaskID, objectives, *res.Report.Solution, telemetryBytes); err != nil {
		s.OnFail(ctx, res.TaskID, time.Now(), fmt.Errorf("failed to save solution: %w", err))
		return
	}

	if err := s.runRepo.MarkCompleted(ctx, res.TaskID, res.FinishedAt, res.RuntimeMs); err != nil {
		s.logger.Error("failed to mark run completed", zap.String("run_id", res.TaskID.String()), zap.Error(err))
	}
}

func (s *Service) OnFail(ctx context.Context, taskID uuid.UUID, finishedAt time.Time, err error) {
	if markErr := s.runRepo.MarkFailed(ctx, taskID, finishedAt, err.Error()); markErr != nil {
		s.logger.Error("failed to mark run failed", zap.String("run_id", taskID.String()), zap.Error(markErr))
	}
}

func (s *Service) requeuePending(ctx context.Context, pendingIDs []uuid.UUID) int {
	if len(pendingIDs) == 0 {
		return 0
	}

	problemCache := make(map[uuid.UUID]*core.Problem)
	solverCache := make(map[uuid.UUID]runner.SolverSpec)
	requeued := 0

	for _, runID := range pendingIDs {
		rec, err := s.runRepo.GetByID(ctx, runID)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			s.logger.Error("failed to load pending run during recovery", zap.String("run_id", runID.String()), zap.Error(err))
			continue
		}

		prob, ok := problemCache[rec.ProblemID]
		if !ok {
			probRec, err := s.problemRepo.GetByID(ctx, rec.ProblemID)
			if err != nil {
				s.OnFail(ctx, runID, time.Now(), fmt.Errorf("failed to load problem %s during recovery: %w", rec.ProblemID, err))
				continue
			}
			p := probRec.Problem
			prob = &p
			problemCache[rec.ProblemID] = prob
		}

		spec, ok := solverCache[rec.SolverID]
		if !ok {
			solverRec, err := s.solverRepo.GetByID(ctx, rec.SolverID)
			if err != nil {
				s.OnFail(ctx, runID, time.Now(), fmt.Errorf("failed to load solver %s during recovery: %w", rec.SolverID, err))
				continue
			}
			spec = runner.SolverSpec{
				Meta:   solverRec.Meta(),
				Name:   solverRec.Name,
				Params: solverRec.Params,
			}
			solverCache[rec.SolverID] = spec
		}

		s.runner.Submit(runner.Task{
			ID:      runID,
			Problem: prob,
			Solver:  spec,
		})
		requeued++
	}

	return requeued
}
