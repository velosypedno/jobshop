package batch

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	batchrepo "github.com/velosypedno/jobshop/internal/backend/repos/batch"
	"go.uber.org/zap"
)

type batchMetadataUpdater interface {
	GetByID(ctx context.Context, id uuid.UUID) (batchrepo.Summary, error)
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error
}

type updateBatchRequest struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
}

func NewUpdateMetadataHandler(repo batchMetadataUpdater, logger *zap.Logger) gin.HandlerFunc {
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

		name := strings.TrimSpace(req.Name)
		if name == "" {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "name is required and must not be empty", nil)
			return
		}

		desc := normalizeOptionalDescription(req.Description)
		if err := repo.UpdateMetadata(c.Request.Context(), id, name, desc); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "batch not found", nil)
				return
			}
			logger.Error("failed to update batch metadata", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update batch", nil)
			return
		}

		rec, err := repo.GetByID(c.Request.Context(), id)
		if err != nil {
			logger.Error("failed to load updated batch", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load updated batch", nil)
			return
		}

		c.JSON(http.StatusOK, toBatchResponse(rec))
	}
}
