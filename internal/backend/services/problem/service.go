package problem

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type factoryConfigStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error)
}

type problemStore interface {
	Create(ctx context.Context, factoryConfigID uuid.UUID, name *string, order core.Order, problem core.Problem) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
	List(ctx context.Context, filter domain.ProblemFilter) ([]domain.Problem, int, error)
	ListByFactoryConfigID(ctx context.Context, factoryConfigID uuid.UUID) ([]domain.Problem, error)
	UpdateName(ctx context.Context, id uuid.UUID, name *string) error
	Delete(ctx context.Context, id uuid.UUID) error
}

type Service struct {
	factoryConfigRepo factoryConfigStore
	problemRepo       problemStore
}

func New(factoryConfigRepo factoryConfigStore, problemRepo problemStore) *Service {
	return &Service{
		factoryConfigRepo: factoryConfigRepo,
		problemRepo:       problemRepo,
	}
}

func (s *Service) CreateFromOrderJSON(
	ctx context.Context,
	factoryConfigID uuid.UUID,
	name *string,
	rawOrder json.RawMessage,
	rawConstraints json.RawMessage,
) (uuid.UUID, error) {
	order, err := codec.DecodeOrder(rawOrder)
	if err != nil {
		return uuid.Nil, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("failed to parse order json: %v", err),
		}
	}
	constraints, err := decodeConstraintsForCreate(rawConstraints)
	if err != nil {
		return uuid.Nil, err
	}
	return s.createWithOrder(ctx, factoryConfigID, name, order, constraints)
}

func (s *Service) CreateFromOrderReader(
	ctx context.Context,
	factoryConfigID uuid.UUID,
	name *string,
	r io.Reader,
	rawConstraints json.RawMessage,
) (uuid.UUID, error) {
	order, err := codec.DecodeOrdersFileReader(r)
	if err != nil {
		return uuid.Nil, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("failed to parse order json: %v", err),
		}
	}
	constraints, err := decodeConstraintsForCreate(rawConstraints)
	if err != nil {
		return uuid.Nil, err
	}
	return s.createWithOrder(ctx, factoryConfigID, name, order, constraints)
}

func decodeConstraintsForCreate(raw json.RawMessage) (core.Constraints, error) {
	constraints, err := codec.DecodeConstraints(raw)
	if err != nil {
		var cErr *core.ConstraintsError
		if errors.As(err, &cErr) {
			return core.Constraints{}, &domain.ValidationError{
				Err:     domain.ErrInvalidConstraints,
				Message: cErr.Error(),
				Details: cErr,
			}
		}
		return core.Constraints{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("failed to parse constraints json: %v", err),
		}
	}
	return constraints, nil
}

func (s *Service) createWithOrder(
	ctx context.Context,
	factoryConfigID uuid.UUID,
	name *string,
	order core.Order,
	constraints core.Constraints,
) (uuid.UUID, error) {
	cfgRecord, err := s.factoryConfigRepo.GetByID(ctx, factoryConfigID)
	if errors.Is(err, sql.ErrNoRows) {
		return uuid.Nil, domain.ErrFactoryConfigNotFound
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("load factory config: %w", err)
	}

	if !cfgRecord.IsValid {
		msg := "cannot create problem from invalid factory configuration"
		if cfgRecord.ValidationError != nil {
			msg = cfgRecord.ValidationError.Error()
		}
		return uuid.Nil, &domain.ValidationError{
			Err:     domain.ErrFactoryConfigInvalid,
			Message: msg,
			Details: cfgRecord.ValidationError,
		}
	}

	manufactory, err := core.NewManufactory(cfgRecord.Config)
	if err != nil {
		var cfgErr *core.FactoryConfigError
		if errors.As(err, &cfgErr) {
			return uuid.Nil, &domain.ValidationError{
				Err:     domain.ErrFactoryConfigInvalid,
				Message: cfgErr.Error(),
				Details: cfgErr,
			}
		}
		return uuid.Nil, fmt.Errorf("initialize manufactory: %w", err)
	}

	prob, err := manufactory.NewProblem(order)
	if err != nil {
		var orderErr *core.OrderError
		if errors.As(err, &orderErr) {
			return uuid.Nil, &domain.ValidationError{
				Err:     domain.ErrInvalidOrder,
				Message: orderErr.Error(),
				Details: orderErr,
			}
		}
		return uuid.Nil, fmt.Errorf("build problem: %w", err)
	}

	if !constraints.IsEmpty() {
		prob, err = prob.WithConstraints(constraints)
		if err != nil {
			var cErr *core.ConstraintsError
			if errors.As(err, &cErr) {
				return uuid.Nil, &domain.ValidationError{
					Err:     domain.ErrInvalidConstraints,
					Message: cErr.Error(),
					Details: cErr,
				}
			}
			return uuid.Nil, fmt.Errorf("apply constraints: %w", err)
		}
	}

	var normalizedName *string
	if name != nil && *name != "" {
		normalizedName = name
	}

	id, err := s.problemRepo.Create(ctx, factoryConfigID, normalizedName, order, *prob)
	if err != nil {
		return uuid.Nil, fmt.Errorf("save problem: %w", err)
	}
	return id, nil
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error) {
	rec, err := s.problemRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Problem{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.Problem{}, err
	}
	return rec, nil
}

func (s *Service) List(ctx context.Context, filter domain.ProblemFilter) ([]domain.Problem, int, error) {
	return s.problemRepo.List(ctx, filter)
}

func (s *Service) ListByFactoryConfigID(ctx context.Context, factoryConfigID uuid.UUID) ([]domain.Problem, error) {
	return s.problemRepo.ListByFactoryConfigID(ctx, factoryConfigID)
}

func (s *Service) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
	err := s.problemRepo.UpdateName(ctx, id, name)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.ErrNotFound
	}
	return err
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.problemRepo.Delete(ctx, id)
}
