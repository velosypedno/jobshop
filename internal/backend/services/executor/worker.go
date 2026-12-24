package executor

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/velosypedno/jobshop/internal/backend/domain"
	"go.uber.org/zap"
)

func (s *Service) runWorker(ctx context.Context, workerIdx int) {
	ticker := time.NewTicker(s.pollInterval)
	defer ticker.Stop()

	for {
		if ctx.Err() != nil {
			return
		}
		wake := s.wakeSignal()

		claimed, err := s.runRepo.ClaimNextPending(ctx, time.Now())
		if err == nil {
			s.execute(workerIdx, claimed)
			continue
		}
		if !errors.Is(err, sql.ErrNoRows) {
			if ctx.Err() != nil {
				return
			}
			s.logger.Error("failed to claim next pending run", zap.Int("worker", workerIdx), zap.Error(err))
		}

		select {
		case <-ctx.Done():
			return
		case <-wake:
		case <-ticker.C:
		}
	}
}

func (s *Service) execute(workerIdx int, claimed domain.ClaimedRun) {
	bgCtx := context.Background()

	fail := func(err error) {
		s.logger.Warn("run failed", zap.Int("worker", workerIdx), zap.String("run_id", claimed.RunID.String()), zap.Error(err))
		if markErr := s.runRepo.MarkFailed(bgCtx, claimed.RunID, time.Now(), err.Error()); markErr != nil {
			s.logger.Error("failed to mark run failed", zap.String("run_id", claimed.RunID.String()), zap.Error(markErr))
		}
	}

	defer func() {
		if rec := recover(); rec != nil {
			s.logger.Error("solver panicked", zap.Int("worker", workerIdx), zap.String("run_id", claimed.RunID.String()), zap.Any("panic", rec), zap.Stack("stack"))
			fail(fmt.Errorf("solver panicked: %v", rec))
		}
	}()

	// 1. Load problem and solver from DB.
	probRec, err := s.problemRepo.GetByID(bgCtx, claimed.ProblemID)
	if err != nil {
		fail(fmt.Errorf("failed to load problem %s: %w", claimed.ProblemID, err))
		return
	}

	solverRec, err := s.solverRepo.GetByID(bgCtx, claimed.SolverID)
	if err != nil {
		fail(fmt.Errorf("failed to load solver %s: %w", claimed.SolverID, err))
		return
	}

	// 2. Build concrete solver from registry.
	meta := solverRec.Meta()
	builder, ok := s.registry.Get(meta)
	if !ok {
		fail(fmt.Errorf("solver builder %s is not registered", meta))
		return
	}

	concreteSolver, err := builder.Build(solverRec.Name, solverRec.Params)
	if err != nil {
		fail(fmt.Errorf("failed to build solver %s: %w", meta, err))
		return
	}

	// 3. Execute solver with panic recovery.
	problem := probRec.Problem
	start := time.Now()
	solveRes := concreteSolver.Solve(&problem)
	elapsed := time.Since(start)

	// 4. Compute objectives, persist solution, and mark run completed.
	makespan := solveRes.Solution.GetPeriod().Duration
	objectives := domain.SolutionObjectives{
		MakespanSeconds: makespan.Seconds(),
		Utilization:     solveRes.Solution.GerUtilizationLevel(),
	}
	if _, err := s.solutionRepo.Create(bgCtx, claimed.RunID, objectives, solveRes.Solution, solveRes.Telemetry); err != nil {
		fail(fmt.Errorf("failed to save solution: %w", err))
		return
	}

	if err := s.runRepo.MarkCompleted(bgCtx, claimed.RunID, time.Now(), elapsed.Milliseconds()); err != nil {
		s.logger.Error("failed to mark run completed", zap.String("run_id", claimed.RunID.String()), zap.Error(err))
	}
}
