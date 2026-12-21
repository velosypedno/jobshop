package runset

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

const MaxRunsPerSet = 1000

type problemReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
}

type runSetStore interface {
	Create(ctx context.Context, spec domain.CreateRunSetSpec) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.RunSetSummary, error)
	List(ctx context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error)
	ListMetrics(ctx context.Context, runSetID uuid.UUID) ([]domain.RunMetricPoint, error)
	UpdateMetadata(ctx context.Context, id uuid.UUID, name *string, description *string) error
	Delete(ctx context.Context, id uuid.UUID) error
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
	ProblemID   uuid.UUID
	SolverID    uuid.UUID
	RunsCount   int
	Name        *string
	Description *string
}

type CreateResult struct {
	ID        uuid.UUID
	RunsCount int
	Status    domain.AggregateStatus
}

type Service struct {
	problemRepo problemReader
	solverRepo  solverReader
	runSetRepo  runSetStore
	runRepo     runsCreator
	reg         builderLookup
	dispatcher  runDispatcher
}

func New(
	problemRepo problemReader,
	solverRepo solverReader,
	runSetRepo runSetStore,
	runRepo runsCreator,
	reg builderLookup,
	dispatcher runDispatcher,
) *Service {
	return &Service{
		problemRepo: problemRepo,
		solverRepo:  solverRepo,
		runSetRepo:  runSetRepo,
		runRepo:     runRepo,
		reg:         reg,
		dispatcher:  dispatcher,
	}
}

func (s *Service) Create(ctx context.Context, input CreateInput) (CreateResult, error) {
	runsCount := input.RunsCount
	if runsCount <= 0 {
		runsCount = 1
	}
	if runsCount > MaxRunsPerSet {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("runs_count %d exceeds maximum limit of %d", runsCount, MaxRunsPerSet),
		}
	}

	probRec, err := s.problemRepo.GetByID(ctx, input.ProblemID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return CreateResult{}, domain.ErrProblemNotFound
		}
		return CreateResult{}, fmt.Errorf("load problem: %w", err)
	}

	solverRec, err := s.solverRepo.GetByID(ctx, input.SolverID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return CreateResult{}, domain.ErrSolverNotFound
		}
		return CreateResult{}, fmt.Errorf("load solver: %w", err)
	}

	key := solverRec.Meta()
	if _, ok := s.reg.Get(key); !ok {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrBuilderNotFound,
			Message: "solver builder is no longer registered",
		}
	}

	runSetID, err := s.runSetRepo.Create(ctx, domain.CreateRunSetSpec{
		ProblemID:   input.ProblemID,
		SolverID:    input.SolverID,
		Name:        normalizeOptionalText(input.Name),
		Description: normalizeOptionalText(input.Description),
		PlannedRuns: runsCount,
	})
	if err != nil {
		return CreateResult{}, fmt.Errorf("create run set: %w", err)
	}

	specs := make([]domain.CreateRunSpec, 0, runsCount)
	for k := 1; k <= runsCount; k++ {
		specs = append(specs, domain.CreateRunSpec{
			RunSetID: runSetID,
			RunIndex: k,
		})
	}

	runIDs, err := s.runRepo.CreateMany(ctx, specs)
	if err != nil {
		return CreateResult{}, fmt.Errorf("create runs: %w", err)
	}

	p := probRec.Problem
	solverSpec := runner.SolverSpec{
		Meta:   key,
		Name:   solverRec.Name,
		Params: solverRec.Params,
	}
	for _, rid := range runIDs {
		s.dispatcher.Submit(runner.Task{
			ID:      rid,
			Problem: &p,
			Solver:  solverSpec,
		})
	}

	return CreateResult{
		ID:        runSetID,
		RunsCount: len(runIDs),
		Status:    domain.AggregateStatusPending,
	}, nil
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (domain.RunSetSummary, error) {
	rec, err := s.runSetRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.RunSetSummary{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.RunSetSummary{}, err
	}
	return rec, nil
}

func (s *Service) List(ctx context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error) {
	return s.runSetRepo.List(ctx, filter)
}

func (s *Service) ListMetrics(ctx context.Context, runSetID uuid.UUID) ([]domain.RunMetricPoint, error) {
	pts, err := s.runSetRepo.ListMetrics(ctx, runSetID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	return pts, err
}

func (s *Service) UpdateMetadata(ctx context.Context, id uuid.UUID, name *string, description *string) (domain.RunSetSummary, error) {
	if err := s.runSetRepo.UpdateMetadata(ctx, id, normalizeOptionalText(name), normalizeOptionalText(description)); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.RunSetSummary{}, domain.ErrNotFound
		}
		return domain.RunSetSummary{}, err
	}
	return s.GetByID(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.runSetRepo.Delete(ctx, id)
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
