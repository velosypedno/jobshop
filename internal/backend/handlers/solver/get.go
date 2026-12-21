package solver

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"go.uber.org/zap"
)

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (solverservice.EnrichedSolver, error)
}

func NewGetHandler(svc solverReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solver uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		rec, err := svc.GetByID(c.Request.Context(), id)
		if errors.Is(err, domain.ErrNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get solver", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get solver", nil)
			return
		}

		c.JSON(http.StatusOK, toSolverResponse(rec))
	}
}
