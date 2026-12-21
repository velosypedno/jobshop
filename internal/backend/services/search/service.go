package search

import (
	"context"
	"fmt"
	"strings"

	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
)

type configSearcher interface {
	List(ctx context.Context, filter domain.FactoryConfigFilter) ([]domain.FactoryConfig, int, error)
}

type problemSearcher interface {
	List(ctx context.Context, filter domain.ProblemFilter) ([]domain.Problem, int, error)
}

type solverSearcher interface {
	List(ctx context.Context, filter domain.SolverFilter) ([]domain.Solver, int, error)
}

type builderLister interface {
	List() []builders.BuilderInfo
}

type ResultItem struct {
	Kind       string
	ID         string
	Title      string
	Subtitle   string
	IsValid    *bool
	Family     string
	Subtype    string
	Version    string
	Deprecated *bool
}

const (
	defaultSearchLimit = 8
	maxSearchLimit     = 25
)

type Service struct {
	configRepo  configSearcher
	problemRepo problemSearcher
	solverRepo  solverSearcher
	reg         builderLister
}

func New(
	configRepo configSearcher,
	problemRepo problemSearcher,
	solverRepo solverSearcher,
	reg builderLister,
) *Service {
	return &Service{
		configRepo:  configRepo,
		problemRepo: problemRepo,
		solverRepo:  solverRepo,
		reg:         reg,
	}
}

func (s *Service) Search(ctx context.Context, rawQuery string, limit int) ([]ResultItem, error) {
	q := strings.TrimSpace(rawQuery)
	if q == "" {
		return []ResultItem{}, nil
	}

	if limit <= 0 {
		limit = defaultSearchLimit
	}
	if limit > maxSearchLimit {
		limit = maxSearchLimit
	}

	items := make([]ResultItem, 0, limit)

	// 1. Factory configs
	configs, _, err := s.configRepo.List(ctx, domain.FactoryConfigFilter{Query: q, Limit: limit})
	if err != nil {
		return nil, fmt.Errorf("search factory configs: %w", err)
	}
	for _, cfg := range configs {
		if len(items) >= limit {
			break
		}
		title := "Unnamed Configuration"
		if cfg.Name != nil && *cfg.Name != "" {
			title = *cfg.Name
		}
		valid := cfg.IsValid
		items = append(items, ResultItem{
			Kind:     "config",
			ID:       cfg.ID.String(),
			Title:    title,
			Subtitle: fmt.Sprintf("Factory Config · %s…", cfg.ID.String()[:8]),
			IsValid:  &valid,
		})
	}

	// 2. Problems
	if len(items) < limit {
		problems, _, err := s.problemRepo.List(ctx, domain.ProblemFilter{Query: q, Limit: limit - len(items)})
		if err != nil {
			return nil, fmt.Errorf("search problems: %w", err)
		}
		for _, p := range problems {
			if len(items) >= limit {
				break
			}
			title := fmt.Sprintf("Problem %s…", p.ID.String()[:8])
			if p.Name != nil && *p.Name != "" {
				title = *p.Name
			}
			items = append(items, ResultItem{
				Kind:     "problem",
				ID:       p.ID.String(),
				Title:    title,
				Subtitle: fmt.Sprintf("Problem · %d jobs", len(p.Problem.Jobs)),
			})
		}
	}

	// 3. Solvers
	if len(items) < limit {
		solvers, _, err := s.solverRepo.List(ctx, domain.SolverFilter{Query: q, Limit: limit - len(items)})
		if err != nil {
			return nil, fmt.Errorf("search solvers: %w", err)
		}
		for _, slv := range solvers {
			if len(items) >= limit {
				break
			}
			items = append(items, ResultItem{
				Kind:     "solver",
				ID:       slv.ID.String(),
				Title:    slv.Name,
				Subtitle: fmt.Sprintf("%s / %s · v%s", slv.Family, slv.Subtype, slv.Version),
				Family:   slv.Family,
				Subtype:  slv.Subtype,
				Version:  slv.Version,
			})
		}
	}

	// 4. Registry Builders
	if len(items) < limit && s.reg != nil {
		qLower := strings.ToLower(q)
		for _, b := range s.reg.List() {
			if len(items) >= limit {
				break
			}
			if strings.Contains(strings.ToLower(b.DisplayName), qLower) ||
				strings.Contains(strings.ToLower(string(b.Family)), qLower) ||
				strings.Contains(strings.ToLower(b.Subtype), qLower) ||
				strings.Contains(strings.ToLower(b.Version), qLower) {
				dep := b.Deprecated
				items = append(items, ResultItem{
					Kind:       "builder",
					ID:         b.SolverMeta.String(),
					Title:      b.DisplayName,
					Subtitle:   fmt.Sprintf("Registry Builder · %s · v%s", b.Subtype, b.Version),
					Family:     string(b.Family),
					Subtype:    b.Subtype,
					Version:    b.Version,
					Deprecated: &dep,
				})
			}
		}
	}

	return items, nil
}
