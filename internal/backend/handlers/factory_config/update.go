package factoryconfig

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

type factoryConfigNameUpdater interface {
	UpdateName(ctx context.Context, id uuid.UUID, name *string) error
}

type updateFactoryConfigNameRequestBody struct {
	Name *string `json:"name"`
}

func NewUpdateNameHandler(svc factoryConfigNameUpdater, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("update factory config name handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		var req updateFactoryConfigNameRequestBody
		if err := c.ShouldBindJSON(&req); err != nil {
			err = fmt.Errorf("update factory config name handler: failed to decode request body: %w", err)
			logger.Warn("failed to decode request body", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		err = svc.UpdateName(c.Request.Context(), id, req.Name)
		if errors.Is(err, domain.ErrNotFound) {
			logger.Warn("factory config not found for name update", zap.String("id", idParam))
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "factory config not found", nil)
			return
		}
		if err != nil {
			err = fmt.Errorf("update factory config name handler: failed to update name: %w", err)
			logger.Error("failed to update factory config name", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update factory config name", nil)
			return
		}

		c.Status(http.StatusNoContent)
	}
}
