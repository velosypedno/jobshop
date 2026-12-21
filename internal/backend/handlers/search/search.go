package search

import (
	"context"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	searchservice "github.com/velosypedno/jobshop/internal/backend/services/search"
	"go.uber.org/zap"
)

type workspaceSearcher interface {
	Search(ctx context.Context, query string, limit int) ([]searchservice.ResultItem, error)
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

func NewSearchHandler(svc workspaceSearcher, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit := 0
		if rawLimit := c.Query("limit"); rawLimit != "" {
			if v, err := strconv.Atoi(rawLimit); err == nil && v > 0 {
				limit = v
			}
		}

		results, err := svc.Search(c.Request.Context(), c.Query("q"), limit)
		if err != nil {
			logger.Error("search failed", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "search failed", nil)
			return
		}

		items := make([]SearchResultItem, 0, len(results))
		for _, r := range results {
			items = append(items, SearchResultItem{
				Kind:       r.Kind,
				ID:         r.ID,
				Title:      r.Title,
				Subtitle:   r.Subtitle,
				IsValid:    r.IsValid,
				Family:     r.Family,
				Subtype:    r.Subtype,
				Version:    r.Version,
				Deprecated: r.Deprecated,
			})
		}

		c.JSON(http.StatusOK, searchResponse{Items: items})
	}
}
