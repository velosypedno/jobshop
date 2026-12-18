package batch

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	batchrepo "github.com/velosypedno/jobshop/internal/backend/repos/batch"
	"go.uber.org/zap"
)

type batchLister interface {
	List(ctx context.Context, filter batchrepo.Filter) ([]batchrepo.Summary, int, error)
}

type listBatchesResponse struct {
	Items  []BatchResponse `json:"items"`
	Total  int             `json:"total"`
	Limit  int             `json:"limit"`
	Offset int             `json:"offset"`
}

func NewListHandler(repo batchLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, offset := handlers.ParsePagination(c)
		filter := batchrepo.Filter{
			Query:  c.Query("q"),
			Limit:  limit,
			Offset: offset,
		}

		records, total, err := repo.List(c.Request.Context(), filter)
		if err != nil {
			logger.Error("failed to list batches", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list batches", nil)
			return
		}

		items := make([]BatchResponse, 0, len(records))
		for _, rec := range records {
			items = append(items, toBatchResponse(rec))
		}

		c.JSON(http.StatusOK, listBatchesResponse{
			Items:  items,
			Total:  total,
			Limit:  limit,
			Offset: offset,
		})
	}
}
