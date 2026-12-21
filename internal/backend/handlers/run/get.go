package run

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
	"go.uber.org/zap"
)

type runReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Run, error)
}

type solutionByRunReader interface {
	GetByRunID(ctx context.Context, runID uuid.UUID) (domain.Solution, error)
}

func NewGetHandler(runRepo runReader, solutionRepo solutionByRunReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		ctx := c.Request.Context()
		rec, err := runRepo.GetByID(ctx, id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "run not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get run", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get run", nil)
			return
		}

		var solResp *solution.SolutionResponse
		solRec, err := solutionRepo.GetByRunID(ctx, id)
		if err == nil {
			r := solution.ToResponse(solRec)
			solResp = &r
		} else if !errors.Is(err, sql.ErrNoRows) {
			logger.Error("failed to load run solution", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load run solution", nil)
			return
		}

		c.JSON(http.StatusOK, RunDetailResponse{
			RunResponse: ToRunResponse(rec),
			Solution:    solResp,
		})
	}
}
