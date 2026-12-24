package batch

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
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

	for _, pid := range input.ProblemIDs {
		if _, err := s.problemRepo.GetByID(ctx, pid); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return CreateResult{}, &domain.ValidationError{
					Err:     domain.ErrProblemNotFound,
					Message: fmt.Sprintf("problem %s not found", pid),
				}
			}
			return CreateResult{}, fmt.Errorf("verify problem %s: %w", pid, err)
		}
	}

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

	runSpecs := make([]domain.CreateRunSpec, 0, totalRuns)
	for _, rsID := range runSetIDs {
		for k := 1; k <= runsPerPair; k++ {
			runSpecs = append(runSpecs, domain.CreateRunSpec{
				RunSetID: rsID,
				RunIndex: k,
			})
		}
	}

	runIDs, err := s.runRepo.CreateMany(ctx, runSpecs)
	if err != nil {
		return CreateResult{}, fmt.Errorf("create batch runs: %w", err)
	}

	if s.notifier != nil {
		s.notifier.WakeUp()
	}

	return CreateResult{
		ID:           batchID,
		RunSetsCount: len(runSetIDs),
		RunsCount:    len(runIDs),
		Status:       domain.AggregateStatusPending,
	}, nil
}
