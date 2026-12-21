package problem

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type problemDeleter interface {
	Delete(ctx context.Context, id uuid.UUID) error
}

func NewDeleteHandler(repo problemDeleter, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("delete problem handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		if err := repo.Delete(c.Request.Context(), id); err != nil {
			if errors.Is(err, domain.ErrResourceInUse) {
				handlers.RespondError(c, http.StatusConflict, handlers.ErrCodeResourceInUse, "problem cannot be deleted because it is referenced by existing runs", nil)
				return
			}
			err = fmt.Errorf("delete problem handler: failed to delete: %w", err)
			logger.Error("failed to delete problem", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to delete problem", nil)
			return
		}

		c.Status(http.StatusNoContent)
	}
}
