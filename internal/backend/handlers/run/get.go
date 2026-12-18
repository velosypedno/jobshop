package run

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	"go.uber.org/zap"
)

type runReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (runrepo.Record, error)
}

type solutionByRunLister interface {
	ListByRunID(ctx context.Context, runID uuid.UUID) ([]solutionrepo.Record, error)
}

func NewGetHandler(runRepo runReader, solutionRepo solutionByRunLister, logger *zap.Logger) gin.HandlerFunc {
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

		solRecords, err := solutionRepo.ListByRunID(ctx, id)
		if err != nil {
			logger.Error("failed to load run solutions", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load run solutions", nil)
			return
		}

		sols := make([]solution.SolutionResponse, 0, len(solRecords))
		for _, sr := range solRecords {
			sols = append(sols, solution.ToResponse(sr))
		}

		c.JSON(http.StatusOK, RunDetailResponse{
			RunResponse: ToRunResponse(rec),
			Solutions:   sols,
		})
	}
}
