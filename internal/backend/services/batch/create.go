package batch

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type CreateInput struct {
	Name        string
	Description *string
	ProblemIDs  []uuid.UUID
	SolverIDs   []uuid.UUID
	RunsPerPair int
}

type CreateResult struct {
	ID           uuid.UUID
	RunSetsCount int
	RunsCount    int
	Status       domain.AggregateStatus
}

func (s *Service) Create(ctx context.Context, input CreateInput) (CreateResult, error) {
	name := strings.TrimSpace(input.Name)
	if name == "" {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "name is required and must not be empty",
		}
	}
	if len(input.ProblemIDs) == 0 {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "problem_ids must contain at least one problem",
		}
	}
	if len(input.SolverIDs) == 0 {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "solver_ids must contain at least one solver",
		}
	}

	runsPerPair := input.RunsPerPair
	if runsPerPair <= 0 {
		runsPerPair = 1
	}

	totalRuns := len(input.ProblemIDs) * len(input.SolverIDs) * runsPerPair
	if totalRuns > MaxRunsPerBatch {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("batch would create %d runs, exceeding maximum limit of %d", totalRuns, MaxRunsPerBatch),
		}
	}

	problemsByID := make(map[uuid.UUID]*core.Problem, len(input.ProblemIDs))
	for _, pid := range input.ProblemIDs {
		probRec, err := s.problemRepo.GetByID(ctx, pid)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return CreateResult{}, &domain.ValidationError{
					Err:     domain.ErrProblemNotFound,
					Message: fmt.Sprintf("problem %s not found", pid),
				}
			}
			return CreateResult{}, fmt.Errorf("verify problem %s: %w", pid, err)
		}
		p := probRec.Problem
		problemsByID[pid] = &p
	}

	solversByID := make(map[uuid.UUID]runner.SolverSpec, len(input.SolverIDs))
	for _, sid := range input.SolverIDs {
		solverRec, err := s.solverRepo.GetByID(ctx, sid)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return CreateResult{}, &domain.ValidationError{
					Err:     domain.ErrSolverNotFound,
					Message: fmt.Sprintf("solver %s not found", sid),
				}
			}
			return CreateResult{}, fmt.Errorf("verify solver %s: %w", sid, err)
		}
		key := solverRec.Meta()
		if _, ok := s.reg.Get(key); !ok {
			return CreateResult{}, &domain.ValidationError{
				Err:     domain.ErrBuilderNotFound,
				Message: fmt.Sprintf("builder %s for solver %s is no longer registered", key, solverRec.Name),
			}
		}
		solversByID[sid] = runner.SolverSpec{
			Meta:   key,
			Name:   solverRec.Name,
			Params: solverRec.Params,
		}
	}

	desc := normalizeOptionalText(input.Description)
	batchID, err := s.batchRepo.Create(ctx, name, desc)
	if err != nil {
		return CreateResult{}, fmt.Errorf("create batch: %w", err)
	}

	runSetSpecs := make([]domain.CreateRunSetSpec, 0, len(input.ProblemIDs)*len(input.SolverIDs))
	for _, pid := range input.ProblemIDs {
		for _, sid := range input.SolverIDs {
			bid := batchID
			runSetSpecs = append(runSetSpecs, domain.CreateRunSetSpec{
				BatchID:     &bid,
				ProblemID:   pid,
				SolverID:    sid,
				PlannedRuns: runsPerPair,
			})
		}
	}

	runSetIDs, err := s.runSetRepo.CreateMany(ctx, runSetSpecs)
	if err != nil {
		return CreateResult{}, fmt.Errorf("create batch run sets: %w", err)
	}

	type pendingTaskMeta struct {
		problemID uuid.UUID
		solverID  uuid.UUID
	}
	runSpecs := make([]domain.CreateRunSpec, 0, totalRuns)
	taskMetas := make([]pendingTaskMeta, 0, totalRuns)
	for i, rsID := range runSetIDs {
		rsSpec := runSetSpecs[i]
		for k := 1; k <= runsPerPair; k++ {
			runSpecs = append(runSpecs, domain.CreateRunSpec{
				RunSetID: rsID,
				RunIndex: k,
			})
			taskMetas = append(taskMetas, pendingTaskMeta{
				problemID: rsSpec.ProblemID,
				solverID:  rsSpec.SolverID,
			})
		}
	}

	runIDs, err := s.runRepo.CreateMany(ctx, runSpecs)
	if err != nil {
		return CreateResult{}, fmt.Errorf("create batch runs: %w", err)
	}

	for i, rid := range runIDs {
		meta := taskMetas[i]
		s.dispatcher.Submit(runner.Task{
			ID:      rid,
			Problem: problemsByID[meta.problemID],
			Solver:  solversByID[meta.solverID],
		})
	}

	return CreateResult{
		ID:           batchID,
		RunSetsCount: len(runSetIDs),
		RunsCount:    len(runIDs),
		Status:       domain.AggregateStatusPending,
	}, nil
}
