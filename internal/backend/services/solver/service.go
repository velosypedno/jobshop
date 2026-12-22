package solver

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type solverStore interface {
	Create(ctx context.Context, name string, description *string, family, subtype, version string, params json.RawMessage) (uuid.UUID, error)
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
	List(ctx context.Context, filter domain.SolverFilter) ([]domain.Solver, int, error)
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error
	Delete(ctx context.Context, id uuid.UUID) error
}

type builderRegistry interface {
	List() []builders.BuilderInfo
	Get(key core.SolverMeta) (builders.Builder, bool)
	Validate(key core.SolverMeta, rawParams json.RawMessage) error
}

type BuilderInfo = builders.BuilderInfo
type JSONSchema = builders.JSONSchema

type EnrichedSolver struct {
	domain.Solver
	IsAvailable  bool
	IsDeprecated bool
}

type CreateInput struct {
	Name        string
	Description *string
	Family      string
	Subtype     string
	Version     string
	Params      json.RawMessage
}

type Service struct {
	reg  builderRegistry
	repo solverStore
}

func New(reg builderRegistry, repo solverStore) *Service {
	return &Service{
		reg:  reg,
		repo: repo,
	}
}

func (s *Service) ListBuilders() []builders.BuilderInfo {
	if s.reg == nil {
		return []builders.BuilderInfo{}
	}
	items := s.reg.List()
	if items == nil {
		return []builders.BuilderInfo{}
	}
	return items
}

func (s *Service) GetBuilder(key core.SolverMeta) (builders.BuilderInfo, error) {
	if s.reg == nil {
		return builders.BuilderInfo{}, domain.ErrBuilderNotFound
	}
	b, ok := s.reg.Get(key)
	if !ok {
		return builders.BuilderInfo{}, domain.ErrBuilderNotFound
	}
	return b.Info(), nil
}

func (s *Service) ValidateParams(family, subtype, version string, rawParams json.RawMessage) error {
	key := core.SolverMeta{
		Family:  core.SolverFamily(strings.TrimSpace(family)),
		Subtype: strings.TrimSpace(subtype),
		Version: strings.TrimSpace(version),
	}
	return s.validateRegistry(key, rawParams)
}

func (s *Service) Create(ctx context.Context, input CreateInput) (uuid.UUID, error) {
	name := strings.TrimSpace(input.Name)
	if name == "" {
		return uuid.Nil, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "name is required and must not be empty",
		}
	}

	key := core.SolverMeta{
		Family:  core.SolverFamily(strings.TrimSpace(input.Family)),
		Subtype: strings.TrimSpace(input.Subtype),
		Version: strings.TrimSpace(input.Version),
	}

	if err := s.validateRegistry(key, input.Params); err != nil {
		return uuid.Nil, err
	}

	description := normalizeOptionalDescription(input.Description)
	return s.repo.Create(
		ctx,
		name,
		description,
		string(key.Family),
		key.Subtype,
		key.Version,
		input.Params,
	)
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (EnrichedSolver, error) {
	rec, err := s.repo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return EnrichedSolver{}, domain.ErrNotFound
	}
	if err != nil {
		return EnrichedSolver{}, err
	}
	return s.enrich(rec), nil
}

func (s *Service) List(ctx context.Context, filter domain.SolverFilter) ([]EnrichedSolver, int, error) {
	records, total, err := s.repo.List(ctx, filter)
	if err != nil {
		return nil, 0, err
	}
	items := make([]EnrichedSolver, 0, len(records))
	for _, rec := range records {
		items = append(items, s.enrich(rec))
	}
	return items, total, nil
}

func (s *Service) UpdateMetadata(ctx context.Context, id uuid.UUID, rawName string, rawDesc *string) (EnrichedSolver, error) {
	name := strings.TrimSpace(rawName)
	if name == "" {
		return EnrichedSolver{}, &domain.ValidationError{
			Err:     domain.ErrInvalidInput,
			Message: "name is required and must not be empty",
		}
	}

	description := normalizeOptionalDescription(rawDesc)
	if err := s.repo.UpdateMetadata(ctx, id, name, description); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return EnrichedSolver{}, domain.ErrNotFound
		}
		return EnrichedSolver{}, err
	}

	return s.GetByID(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.repo.Delete(ctx, id)
}

func (s *Service) enrich(rec domain.Solver) EnrichedSolver {
	if len(bytes.TrimSpace(rec.Params)) == 0 {
		rec.Params = json.RawMessage(`{}`)
	}
	var isAvailable, isDeprecated bool
	if s.reg != nil {
		if b, ok := s.reg.Get(rec.Meta()); ok {
			isAvailable = true
			isDeprecated = b.Info().Deprecated
		}
	}
	return EnrichedSolver{
		Solver:       rec,
		IsAvailable:  isAvailable,
		IsDeprecated: isDeprecated,
	}
}

func (s *Service) validateRegistry(key core.SolverMeta, rawParams json.RawMessage) error {
	if s.reg == nil {
		return domain.ErrBuilderNotFound
	}
	err := s.reg.Validate(key, rawParams)
	if err == nil {
		return nil
	}
	if errors.Is(err, registry.ErrBuilderNotFound) {
		return &domain.ValidationError{
			Err:     domain.ErrBuilderNotFound,
			Message: err.Error(),
		}
	}
	if errors.Is(err, registry.ErrBuilderDeprecated) {
		return &domain.ValidationError{
			Err:     domain.ErrBuilderDeprecated,
			Message: err.Error(),
		}
	}
	var paramsErr *builders.SolverParamsError
	if errors.As(err, &paramsErr) {
		return &domain.ValidationError{
			Err:     domain.ErrInvalidSolverParams,
			Message: paramsErr.Error(),
			Details: paramsErr,
		}
	}
	return err
}

func normalizeOptionalDescription(desc *string) *string {
	if desc == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*desc)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}
