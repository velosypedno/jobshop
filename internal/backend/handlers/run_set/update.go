package runset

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

type runSetMetadataUpdater interface {
	UpdateMetadata(ctx context.Context, id uuid.UUID, name *string, description *string) (domain.RunSetSummary, error)
}

type updateRunSetRequest struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
}

func NewUpdateMetadataHandler(svc runSetMetadataUpdater, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		var req updateRunSetRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		rec, err := svc.UpdateMetadata(c.Request.Context(), id, req.Name, req.Description)
		if errors.Is(err, domain.ErrNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "run set not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to update run set metadata", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update run set", nil)
			return
		}

		c.JSON(http.StatusOK, ToRunSetResponse(rec))
	}
}
