package solver

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"go.uber.org/zap"
)

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (solverrepo.Record, error)
}

func NewGetHandler(reg builderLookup, repo solverReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solver uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		rec, err := repo.GetByID(c.Request.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get solver", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get solver", nil)
			return
		}

		c.JSON(http.StatusOK, toSolverResponse(rec, reg))
	}
}
