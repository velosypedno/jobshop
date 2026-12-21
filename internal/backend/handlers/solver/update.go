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

type solverMetadataUpdater interface {
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) (solverservice.EnrichedSolver, error)
}

type updateSolverRequest struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
}

func NewUpdateMetadataHandler(svc solverMetadataUpdater, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solver uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		var req updateSolverRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode update solver request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		rec, err := svc.UpdateMetadata(c.Request.Context(), id, req.Name, req.Description)
		if errors.Is(err, domain.ErrInvalidInput) {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
			return
		}
		if errors.Is(err, domain.ErrNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to update solver metadata", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update solver", nil)
			return
		}

		c.JSON(http.StatusOK, toSolverResponse(rec))
	}
}
