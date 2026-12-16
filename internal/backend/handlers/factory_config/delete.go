package factoryconfig

import (
	"context"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type deleteFactoryConfigRepo interface {
	Delete(ctx context.Context, id uuid.UUID) error
}

func NewDeleteHandler(repo deleteFactoryConfigRepo, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("delete factory config handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		err = repo.Delete(c.Request.Context(), id)
		if err != nil {
			err = fmt.Errorf("delete factory config handler: failed to delete: %w", err)
			logger.Error("failed to delete factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to delete factory config", nil)
			return
		}

		c.Status(http.StatusNoContent)
	}
}
