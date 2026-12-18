package solver

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"go.uber.org/zap"
)

type solverMetadataUpdater interface {
	GetByID(ctx context.Context, id uuid.UUID) (solverrepo.Record, error)
	UpdateMetadata(ctx context.Context, id uuid.UUID, name string, description *string) error
}

type updateSolverRequest struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
}

func NewUpdateMetadataHandler(reg builderLookup, repo solverMetadataUpdater, logger *zap.Logger) gin.HandlerFunc {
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

		name := strings.TrimSpace(req.Name)
		if name == "" {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "name is required and must not be empty", nil)
			return
		}

		description := normalizeOptionalDescription(req.Description)
		if err := repo.UpdateMetadata(c.Request.Context(), id, name, description); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
				return
			}
			logger.Error("failed to update solver metadata", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to update solver", nil)
			return
		}

		rec, err := repo.GetByID(c.Request.Context(), id)
		if err != nil {
			logger.Error("failed to load updated solver", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load updated solver", nil)
			return
		}

		c.JSON(http.StatusOK, toSolverResponse(rec, reg))
	}
}
