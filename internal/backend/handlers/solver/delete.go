package solver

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

type solverDeleter interface {
	Delete(ctx context.Context, id uuid.UUID) error
}

func NewDeleteHandler(repo solverDeleter, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solver uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		if err := repo.Delete(c.Request.Context(), id); err != nil {
			if errors.Is(err, domain.ErrResourceInUse) {
				handlers.RespondError(c, http.StatusConflict, handlers.ErrCodeResourceInUse, "solver cannot be deleted because it is referenced by existing runs", nil)
				return
			}
			logger.Error("failed to delete solver", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to delete solver", nil)
			return
		}

		c.Status(http.StatusNoContent)
	}
}
