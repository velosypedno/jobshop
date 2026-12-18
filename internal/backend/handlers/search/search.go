package search

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	factoryconfigrepo "github.com/velosypedno/jobshop/internal/backend/repos/factory_config"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"go.uber.org/zap"
)

type configSearcher interface {
	List(ctx context.Context, filter factoryconfigrepo.Filter) ([]factoryconfigrepo.Record, int, error)
}

type problemSearcher interface {
	List(ctx context.Context, filter problemrepo.Filter) ([]problemrepo.Record, int, error)
}

type solverSearcher interface {
	List(ctx context.Context, filter solverrepo.Filter) ([]solverrepo.Record, int, error)
}

type builderLister interface {
	List() []builders.BuilderInfo
}

type SearchResultItem struct {
	Kind       string `json:"kind"` // config | problem | solver | builder
	ID         string `json:"id"`
	Title      string `json:"title"`
	Subtitle   string `json:"subtitle"`
	IsValid    *bool  `json:"is_valid,omitempty"`
	Family     string `json:"family,omitempty"`
	Subtype    string `json:"subtype,omitempty"`
	Version    string `json:"version,omitempty"`
	Deprecated *bool  `json:"deprecated,omitempty"`
}

type searchResponse struct {
	Items []SearchResultItem `json:"items"`
}

const (
	defaultSearchLimit = 8
	maxSearchLimit     = 25
)

func NewSearchHandler(
	configRepo configSearcher,
	problemRepo problemSearcher,
	solverRepo solverSearcher,
	reg builderLister,
	logger *zap.Logger,
) gin.HandlerFunc {
	return func(c *gin.Context) {
		q := strings.TrimSpace(c.Query("q"))
		if q == "" {
			c.JSON(http.StatusOK, searchResponse{Items: []SearchResultItem{}})
			return
		}

		limit := defaultSearchLimit
		if rawLimit := c.Query("limit"); rawLimit != "" {
			if v, err := strconv.Atoi(rawLimit); err == nil && v > 0 {
				limit = v
			}
		}
		if limit > maxSearchLimit {
			limit = maxSearchLimit
		}

		ctx := c.Request.Context()
		items := make([]SearchResultItem, 0, limit)

		// 1. Factory configs
		configs, _, err := configRepo.List(ctx, factoryconfigrepo.Filter{Query: q, Limit: limit})
		if err != nil {
			logger.Error("search: failed to query factory configs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "search failed", nil)
			return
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
			items = append(items, SearchResultItem{
				Kind:     "config",
				ID:       cfg.ID.String(),
				Title:    title,
				Subtitle: fmt.Sprintf("Factory Config · %s…", cfg.ID.String()[:8]),
				IsValid:  &valid,
			})
		}

		// 2. Problems
		if len(items) < limit {
			problems, _, err := problemRepo.List(ctx, problemrepo.Filter{Query: q, Limit: limit - len(items)})
			if err != nil {
				logger.Error("search: failed to query problems", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "search failed", nil)
				return
			}
			for _, p := range problems {
				if len(items) >= limit {
					break
				}
				title := fmt.Sprintf("Problem %s…", p.ID.String()[:8])
				if p.Name != nil && *p.Name != "" {
					title = *p.Name
				}
				items = append(items, SearchResultItem{
					Kind:     "problem",
					ID:       p.ID.String(),
					Title:    title,
					Subtitle: fmt.Sprintf("Problem · %d jobs", len(p.Problem.Jobs)),
				})
			}
		}

		// 3. Solvers
		if len(items) < limit {
			solvers, _, err := solverRepo.List(ctx, solverrepo.Filter{Query: q, Limit: limit - len(items)})
			if err != nil {
				logger.Error("search: failed to query solvers", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "search failed", nil)
				return
			}
			for _, s := range solvers {
				if len(items) >= limit {
					break
				}
				items = append(items, SearchResultItem{
					Kind:     "solver",
					ID:       s.ID.String(),
					Title:    s.Name,
					Subtitle: fmt.Sprintf("%s / %s · v%s", s.Family, s.Subtype, s.Version),
					Family:   s.Family,
					Subtype:  s.Subtype,
					Version:  s.Version,
				})
			}
		}

		// 4. Registry Builders
		if len(items) < limit && reg != nil {
			qLower := strings.ToLower(q)
			for _, b := range reg.List() {
				if len(items) >= limit {
					break
				}
				if strings.Contains(strings.ToLower(b.DisplayName), qLower) ||
					strings.Contains(strings.ToLower(string(b.Family)), qLower) ||
					strings.Contains(strings.ToLower(b.Subtype), qLower) ||
					strings.Contains(strings.ToLower(b.Version), qLower) {
					dep := b.Deprecated
					items = append(items, SearchResultItem{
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

		c.JSON(http.StatusOK, searchResponse{Items: items})
	}
}
