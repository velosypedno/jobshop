package runset

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type runSetMetricsLister interface {
	ListMetrics(ctx context.Context, runSetID uuid.UUID) ([]domain.RunMetricPoint, error)
}

type runMetricPointResponse struct {
	RunID           uuid.UUID `json:"run_id"`
	RunIndex        int       `json:"run_index"`
	MakespanSeconds float64   `json:"makespan_seconds"`
	Utilization     float64   `json:"utilization"`
	RuntimeMs       int64     `json:"runtime_ms"`
}

type listRunSetMetricsResponse struct {
	Items []runMetricPointResponse `json:"items"`
}

func NewMetricsHandler(repo runSetMetricsLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		points, err := repo.ListMetrics(c.Request.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "run set not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to list run set metrics", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list run set metrics", nil)
			return
		}

		items := make([]runMetricPointResponse, 0, len(points))
		for _, pt := range points {
			items = append(items, runMetricPointResponse{
				RunID:           pt.RunID,
				RunIndex:        pt.RunIndex,
				MakespanSeconds: pt.MakespanSeconds,
				Utilization:     pt.Utilization,
				RuntimeMs:       pt.RuntimeMs,
			})
		}

		c.JSON(http.StatusOK, listRunSetMetricsResponse{Items: items})
	}
}
