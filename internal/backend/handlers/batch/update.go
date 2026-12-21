package batch

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type batchMetadataUpdater interface {
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) (domain.BatchSummary, error)
}

type updateBatchRequest struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
}

func NewUpdateMetadataHandler(svc batchMetadataUpdater, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		var req updateBatchRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		rec, err := svc.UpdateMetadata(c.Request.Context(), id, req.Name, req.Description)
		if errors.Is(err, domain.ErrInvalidInput) {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
			return
		}
		if errors.Is(err, domain.ErrNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "batch not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to update batch metadata", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update batch", nil)
			return
		}

		c.JSON(http.StatusOK, toBatchResponse(rec))
	}
}
