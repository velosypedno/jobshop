package batch

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/internal/backend/services/run/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

const MaxRunsPerBatch = 1000

type problemReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
}

type batchStore interface {
	Create(ctx context.Context, name string, description *string) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.BatchSummary, error)
	List(ctx context.Context, filter domain.BatchFilter) ([]domain.BatchSummary, int, error)
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error
	Delete(ctx context.Context, id uuid.UUID) error
}

type runSetStore interface {
	CreateMany(ctx context.Context, specs []domain.CreateRunSetSpec) ([]uuid.UUID, error)
	ListBatchMembers(ctx context.Context, batchID uuid.UUID) ([]domain.BatchRunSetMember, error)
}

type runsCreator interface {
	CreateMany(ctx context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type runDispatcher interface {
	Submit(task runner.Task)
}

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

type Service struct {
	problemRepo problemReader
	solverRepo  solverReader
	batchRepo   batchStore
	runSetRepo  runSetStore
	runRepo     runsCreator
	reg         builderLookup
	dispatcher  runDispatcher
}

func New(
	problemRepo problemReader,
	solverRepo solverReader,
	batchRepo batchStore,
	runSetRepo runSetStore,
	runRepo runsCreator,
	reg builderLookup,
	dispatcher runDispatcher,
) *Service {
	return &Service{
		problemRepo: problemRepo,
		solverRepo:  solverRepo,
		batchRepo:   batchRepo,
		runSetRepo:  runSetRepo,
		runRepo:     runRepo,
		reg:         reg,
		dispatcher:  dispatcher,
	}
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

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (domain.BatchSummary, error) {
	rec, err := s.batchRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.BatchSummary{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.BatchSummary{}, err
	}
	return rec, nil
}

func (s *Service) List(ctx context.Context, filter domain.BatchFilter) ([]domain.BatchSummary, int, error) {
	return s.batchRepo.List(ctx, filter)
}

func (s *Service) UpdateMetadata(ctx context.Context, id uuid.UUID, rawName string, rawDesc *string) (domain.BatchSummary, error) {
	name := strings.TrimSpace(rawName)
	if name == "" {
		return domain.BatchSummary{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "name is required and must not be empty",
		}
	}
	if err := s.batchRepo.UpdateMetadata(ctx, id, name, normalizeOptionalText(rawDesc)); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.BatchSummary{}, domain.ErrNotFound
		}
		return domain.BatchSummary{}, err
	}
	return s.GetByID(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.batchRepo.Delete(ctx, id)
}

func normalizeOptionalText(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}
