package runset

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type runSetReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.RunSetSummary, error)
}

func NewGetHandler(runSetRepo runSetReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		rec, err := runSetRepo.GetByID(c.Request.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "run set not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get run set", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get run set", nil)
			return
		}

		c.JSON(http.StatusOK, ToRunSetResponse(rec))
	}
}
