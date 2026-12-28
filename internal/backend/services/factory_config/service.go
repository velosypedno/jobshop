package factoryconfig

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
	Create(ctx context.Context, params domain.CreateFactoryConfigParams) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error)
	List(ctx context.Context, filter domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error)
	UpdateName(ctx context.Context, id uuid.UUID, name *string) error
	Delete(ctx context.Context, id uuid.UUID) error
}

type CreateResult struct {
	ID              uuid.UUID
	ParentID        *uuid.UUID
	IsValid         bool
	ValidationError *core.FactoryConfigError
}

type ValidateResult struct {
	IsValid         bool
	ValidationError *core.FactoryConfigError
	ParsedConfig    json.RawMessage
}

type Service struct {
	repo factoryConfigStore
}

func New(repo factoryConfigStore) *Service {
	return &Service{repo: repo}
}

func validateFactoryConfig(config core.FactoryConfig) (bool, *core.FactoryConfigError, error) {
	if _, err := core.NewManufactory(config); err != nil {
		var cfgErr *core.FactoryConfigError
		if errors.As(err, &cfgErr) {
			return false, cfgErr, nil
		}
		return false, nil, err
	}
	return true, nil, nil
}

func (s *Service) CreateFromReader(
	ctx context.Context,
	name *string,
	parentID *uuid.UUID,
	r io.Reader,
) (CreateResult, error) {
	config, err := codec.DecodeNewFactoryConfigReader(r)
	if err != nil {
		return CreateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("failed to parse config json: %v", err),
		}
	}

	isValid, cfgErr, err := validateFactoryConfig(config)
	if err != nil {
		return CreateResult{}, fmt.Errorf("validate factory config: %w", err)
	}

	var normalizedName *string
	if name != nil && *name != "" {
		normalizedName = name
	}

	id, err := s.repo.Create(ctx, domain.CreateFactoryConfigParams{
		Name:            normalizedName,
		ParentID:        parentID,
		Config:          config,
		IsValid:         isValid,
		ValidationError: cfgErr,
	})
	if err != nil {
		return CreateResult{}, err
	}

	return CreateResult{
		ID:              id,
		ParentID:        parentID,
		IsValid:         isValid,
		ValidationError: cfgErr,
	}, nil
}

func (s *Service) ValidateFromReader(r io.Reader) (ValidateResult, error) {
	config, err := codec.DecodeNewFactoryConfigReader(r)
	if err != nil {
		return ValidateResult{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: fmt.Sprintf("failed to parse json: %v", err),
		}
	}

	isValid, cfgErr, err := validateFactoryConfig(config)
	if err != nil {
		return ValidateResult{}, fmt.Errorf("validate factory config: %w", err)
	}

	parsedJSON, err := codec.EncodeFactoryConfig(config)
	if err != nil {
		return ValidateResult{}, fmt.Errorf("marshal parsed factory config: %w", err)
	}

	return ValidateResult{
		IsValid:         isValid,
		ValidationError: cfgErr,
		ParsedConfig:    parsedJSON,
	}, nil
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error) {
	rec, err := s.repo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.FactoryConfig{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.FactoryConfig{}, err
	}
	return rec, nil
}

func (s *Service) List(ctx context.Context, filter domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error) {
	return s.repo.List(ctx, filter)
}

func (s *Service) UpdateName(ctx context.Context, id uuid.UUID, name *string) error {
	err := s.repo.UpdateName(ctx, id, name)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.ErrNotFound
	}
	return err
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.repo.Delete(ctx, id)
}
