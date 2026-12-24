package batch

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type ExpandInput struct {
	ProblemIDs  []uuid.UUID
	SolverIDs   []uuid.UUID
	RunsPerPair int
}

type ExpandResult struct {
	ID                uuid.UUID
	AddedRunSetsCount int
	AddedRunsCount    int
	RunsPerPair       int
	Status            domain.AggregateStatus
}

type pairKey struct {
	problemID uuid.UUID
	solverID  uuid.UUID
}

func (s *Service) Expand(ctx context.Context, batchID uuid.UUID, input ExpandInput) (ExpandResult, error) {
	if len(input.ProblemIDs) == 0 && len(input.SolverIDs) == 0 {
		return ExpandResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "at least one problem_id or solver_id is required to expand a batch",
		}
	}

	summary, err := s.batchRepo.GetByID(ctx, batchID)
	if errors.Is(err, sql.ErrNoRows) {
		return ExpandResult{}, domain.ErrNotFound
	}
	if err != nil {
		return ExpandResult{}, fmt.Errorf("load batch %s: %w", batchID, err)
	}

	members, err := s.runSetRepo.ListBatchMembers(ctx, batchID)
	if err != nil {
		return ExpandResult{}, fmt.Errorf("list batch members %s: %w", batchID, err)
	}

	existingPairs := make(map[pairKey]struct{}, len(members))
	existingProblemSet := make(map[uuid.UUID]struct{})
	existingSolverSet := make(map[uuid.UUID]struct{})
	var allProblems []uuid.UUID
	var allSolvers []uuid.UUID

	plannedCounts := make(map[int]int)
	var plannedOrder []int

	for _, m := range members {
		existingPairs[pairKey{problemID: m.ProblemID, solverID: m.SolverID}] = struct{}{}
		if _, ok := existingProblemSet[m.ProblemID]; !ok {
			existingProblemSet[m.ProblemID] = struct{}{}
			allProblems = append(allProblems, m.ProblemID)
		}
		if _, ok := existingSolverSet[m.SolverID]; !ok {
			existingSolverSet[m.SolverID] = struct{}{}
			allSolvers = append(allSolvers, m.SolverID)
		}
		if m.PlannedRuns > 0 {
			if plannedCounts[m.PlannedRuns] == 0 {
				plannedOrder = append(plannedOrder, m.PlannedRuns)
			}
			plannedCounts[m.PlannedRuns]++
		}
	}

	for _, pid := range input.ProblemIDs {
		if _, ok := existingProblemSet[pid]; !ok {
			existingProblemSet[pid] = struct{}{}
			allProblems = append(allProblems, pid)
		}
	}
	for _, sid := range input.SolverIDs {
		if _, ok := existingSolverSet[sid]; !ok {
			existingSolverSet[sid] = struct{}{}
			allSolvers = append(allSolvers, sid)
		}
	}

	newPairSet := make(map[pairKey]struct{})
	var newPairs []pairKey
	addPair := func(pid, sid uuid.UUID) {
		key := pairKey{problemID: pid, solverID: sid}
		if _, exists := existingPairs[key]; exists {
			return
		}
		if _, added := newPairSet[key]; added {
			return
		}
		newPairSet[key] = struct{}{}
		newPairs = append(newPairs, key)
	}

	for _, pid := range input.ProblemIDs {
		for _, sid := range allSolvers {
			addPair(pid, sid)
		}
	}
	for _, pid := range allProblems {
		for _, sid := range input.SolverIDs {
			addPair(pid, sid)
		}
	}

	if len(newPairs) == 0 {
		return ExpandResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "no new problem-solver pairs to add to this batch",
		}
	}

	runsPerPair := input.RunsPerPair
	if runsPerPair <= 0 {
		runsPerPair = defaultPlannedRuns(plannedCounts, plannedOrder)
	}

	totalNewRuns := len(newPairs) * runsPerPair
	if totalNewRuns > MaxRunsPerBatch {
		return ExpandResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("expansion would create %d runs, exceeding maximum limit of %d per operation", totalNewRuns, MaxRunsPerBatch),
		}
	}

	neededProblems := make([]uuid.UUID, 0)
	neededProblemSet := make(map[uuid.UUID]struct{})
	neededSolvers := make([]uuid.UUID, 0)
	neededSolverSet := make(map[uuid.UUID]struct{})
	for _, pair := range newPairs {
		if _, ok := neededProblemSet[pair.problemID]; !ok {
			neededProblemSet[pair.problemID] = struct{}{}
			neededProblems = append(neededProblems, pair.problemID)
		}
		if _, ok := neededSolverSet[pair.solverID]; !ok {
			neededSolverSet[pair.solverID] = struct{}{}
			neededSolvers = append(neededSolvers, pair.solverID)
		}
	}

	problemsByID := make(map[uuid.UUID]*core.Problem, len(neededProblems))
	for _, pid := range neededProblems {
		probRec, err := s.problemRepo.GetByID(ctx, pid)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return ExpandResult{}, &domain.ValidationError{
					Err:     domain.ErrProblemNotFound,
					Message: fmt.Sprintf("problem %s not found", pid),
				}
			}
			return ExpandResult{}, fmt.Errorf("verify problem %s: %w", pid, err)
		}
		p := probRec.Problem
		problemsByID[pid] = &p
	}

	solversByID := make(map[uuid.UUID]runner.SolverSpec, len(neededSolvers))
	for _, sid := range neededSolvers {
		solverRec, err := s.solverRepo.GetByID(ctx, sid)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return ExpandResult{}, &domain.ValidationError{
					Err:     domain.ErrSolverNotFound,
					Message: fmt.Sprintf("solver %s not found", sid),
				}
			}
			return ExpandResult{}, fmt.Errorf("verify solver %s: %w", sid, err)
		}
		key := solverRec.Meta()
		if _, ok := s.reg.Get(key); !ok {
			return ExpandResult{}, &domain.ValidationError{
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

	runSetSpecs := make([]domain.CreateRunSetSpec, 0, len(newPairs))
	for _, pair := range newPairs {
		bid := batchID
		runSetSpecs = append(runSetSpecs, domain.CreateRunSetSpec{
			BatchID:     &bid,
			ProblemID:   pair.problemID,
			SolverID:    pair.solverID,
			PlannedRuns: runsPerPair,
		})
	}

	runSetIDs, err := s.runSetRepo.CreateMany(ctx, runSetSpecs)
	if err != nil {
		return ExpandResult{}, fmt.Errorf("create expanded batch run sets: %w", err)
	}

	type pendingTaskMeta struct {
		problemID uuid.UUID
		solverID  uuid.UUID
	}
	runSpecs := make([]domain.CreateRunSpec, 0, totalNewRuns)
	taskMetas := make([]pendingTaskMeta, 0, totalNewRuns)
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
		return ExpandResult{}, fmt.Errorf("create expanded batch runs: %w", err)
	}

	for i, rid := range runIDs {
		meta := taskMetas[i]
		s.dispatcher.Submit(runner.Task{
			ID:      rid,
			Problem: problemsByID[meta.problemID],
			Solver:  solversByID[meta.solverID],
		})
	}

	updatedCounts := summary.Counts
	updatedCounts.Total += len(runIDs)
	updatedCounts.Pending += len(runIDs)

	return ExpandResult{
		ID:                batchID,
		AddedRunSetsCount: len(runSetIDs),
		AddedRunsCount:    len(runIDs),
		RunsPerPair:       runsPerPair,
		Status:            domain.ComputeAggregateStatus(updatedCounts),
	}, nil
}

func defaultPlannedRuns(counts map[int]int, order []int) int {
	if len(order) == 0 {
		return 1
	}
	bestVal := order[0]
	bestCount := counts[bestVal]
	for _, v := range order[1:] {
		if counts[v] > bestCount {
			bestVal = v
			bestCount = counts[v]
		}
	}
	return bestVal
}
