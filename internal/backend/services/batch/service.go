package batch

import (
	"context"
	"database/sql"
	"errors"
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

type Service struct {
	problemRepo problemReader
	solverRepo  solverReader
	batchRepo   batchStore
	runSetRepo  runSetStore
	runRepo     runsCreator

	reg        builderLookup
	dispatcher runDispatcher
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

		reg:        reg,
		dispatcher: dispatcher,
	}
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
