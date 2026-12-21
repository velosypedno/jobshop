package solver

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"go.uber.org/zap"
)

type solverLister interface {
	List(ctx context.Context, filter domain.SolverFilter) ([]solverservice.EnrichedSolver, int, error)
}

type listSolversResponse struct {
	Items  []solverResponse `json:"items"`
	Total  int              `json:"total"`
	Limit  int              `json:"limit"`
	Offset int              `json:"offset"`
}

func NewListHandler(svc solverLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := domain.SolverFilter{
			Query:  c.Query("q"),
			Family: c.Query("family"),
			Limit:  limit,
			Offset: offset,
		}

		records, total, err := svc.List(c.Request.Context(), filter)
		if err != nil {
			logger.Error("failed to list solvers", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list solvers", nil)
			return
		}

		items := make([]solverResponse, 0, len(records))
		for _, rec := range records {
			items = append(items, toSolverResponse(rec))
		}

		c.JSON(http.StatusOK, listSolversResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}
