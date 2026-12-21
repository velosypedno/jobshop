package runset

import (
	"context"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type runSetLister interface {
	List(ctx context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error)
}

type listRunSetsResponse struct {
	Items  []RunSetResponse `json:"items"`
	Total  int              `json:"total"`
	Limit  int              `json:"limit"`
	Offset int              `json:"offset"`
}

func NewListHandler(repo runSetLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := domain.RunSetFilter{
			Query:  c.Query("q"),
			Limit:  limit,
			Offset: offset,
		}

		if rawBatchID := c.Query("batch_id"); rawBatchID != "" {
			id, err := uuid.Parse(rawBatchID)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid batch_id uuid format", nil)
				return
			}
			filter.BatchID = &id
		}
		if rawProblemID := c.Query("problem_id"); rawProblemID != "" {
			id, err := uuid.Parse(rawProblemID)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid problem_id uuid format", nil)
				return
			}
			filter.ProblemID = &id
		}
		if rawSolverID := c.Query("solver_id"); rawSolverID != "" {
			id, err := uuid.Parse(rawSolverID)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid solver_id uuid format", nil)
				return
			}
			filter.SolverID = &id
		}
		if rawStandalone := c.Query("standalone"); rawStandalone != "" {
			val, err := strconv.ParseBool(rawStandalone)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "standalone must be true or false", nil)
				return
			}
			filter.Standalone = &val
		}

		records, total, err := repo.List(c.Request.Context(), filter)
		if err != nil {
			logger.Error("failed to list run sets", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list run sets", nil)
			return
		}

		items := make([]RunSetResponse, 0, len(records))
		for _, rec := range records {
			items = append(items, ToRunSetResponse(rec))
		}

		c.JSON(http.StatusOK, listRunSetsResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}
