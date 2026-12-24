package run

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
)

type runStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Run, error)
	List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error)
	Delete(ctx context.Context, id uuid.UUID) error
}

type solutionStore interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solution, error)
	GetByRunID(ctx context.Context, runID uuid.UUID) (domain.Solution, error)
}

type RunDetail struct {
	Run      domain.Run
	Solution *domain.Solution
}

type Service struct {
	runRepo      runStore
	solutionRepo solutionStore
}

func New(runRepo runStore, solutionRepo solutionStore) *Service {
	return &Service{
		runRepo:      runRepo,
		solutionRepo: solutionRepo,
	}
}

func (s *Service) List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error) {
	return s.runRepo.List(ctx, filter)
}

func (s *Service) GetDetail(ctx context.Context, id uuid.UUID) (RunDetail, error) {
	rec, err := s.runRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return RunDetail{}, domain.ErrNotFound
	}
	if err != nil {
		return RunDetail{}, err
	}

	var solPtr *domain.Solution
	solRec, err := s.solutionRepo.GetByRunID(ctx, id)
	if err == nil {
		solPtr = &solRec
	} else if !errors.Is(err, sql.ErrNoRows) {
		return RunDetail{}, fmt.Errorf("load run solution: %w", err)
	}

	return RunDetail{
		Run:      rec,
		Solution: solPtr,
	}, nil
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.runRepo.Delete(ctx, id)
}

func (s *Service) GetSolution(ctx context.Context, id uuid.UUID) (domain.Solution, error) {
	rec, err := s.solutionRepo.GetByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Solution{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.Solution{}, err
	}
	return rec, nil
}
