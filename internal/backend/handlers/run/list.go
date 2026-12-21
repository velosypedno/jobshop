package run

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type runLister interface {
	List(ctx context.Context, filter domain.RunFilter) ([]domain.Run, int, error)
}

type listRunsResponse struct {
	Items  []RunResponse `json:"items"`
	Total  int           `json:"total"`
	Limit  int           `json:"limit"`
	Offset int           `json:"offset"`
}

func NewListHandler(repo runLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := domain.RunFilter{
			Limit:  limit,
			Offset: offset,
		}

		if rawRunSetID := c.Query("run_set_id"); rawRunSetID != "" {
			id, err := uuid.Parse(rawRunSetID)
			if err != nil {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid run_set_id uuid format", nil)
				return
			}
			filter.RunSetID = &id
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
		if rawStatus := c.Query("status"); rawStatus != "" {
			if !domain.RunStatus(rawStatus).IsValid() {
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid run status filter", nil)
				return
			}
			filter.Status = rawStatus
		}

		records, total, err := repo.List(c.Request.Context(), filter)
		if err != nil {
			logger.Error("failed to list runs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list runs", nil)
			return
		}

		items := make([]RunResponse, 0, len(records))
		for _, rec := range records {
			items = append(items, ToRunResponse(rec))
		}

		c.JSON(http.StatusOK, listRunsResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}
