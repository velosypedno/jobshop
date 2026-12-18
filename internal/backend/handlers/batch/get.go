package batch

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	runhandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run"
	"github.com/velosypedno/jobshop/internal/backend/repos"
	batchrepo "github.com/velosypedno/jobshop/internal/backend/repos/batch"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	"go.uber.org/zap"
)

type batchReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (batchrepo.Summary, error)
}

type batchRunsLister interface {
	List(ctx context.Context, filter runrepo.Filter) ([]runrepo.Record, int, error)
}

func NewGetHandler(batchRepo batchReader, runRepo batchRunsLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		ctx := c.Request.Context()
		rec, err := batchRepo.GetByID(ctx, id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "batch not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get batch", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get batch", nil)
			return
		}

		runRecords, _, err := runRepo.List(ctx, runrepo.Filter{
			BatchID: &id,
			Limit:   repos.MaxListLimit,
			Offset:  0,
		})
		if err != nil {
			logger.Error("failed to list batch runs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list batch runs", nil)
			return
		}

		runs := make([]runhandlers.RunResponse, 0, len(runRecords))
		for _, rr := range runRecords {
			runs = append(runs, runhandlers.ToRunResponse(rr))
		}

		c.JSON(http.StatusOK, BatchDetailResponse{
			BatchResponse: toBatchResponse(rec),
			Runs:          runs,
		})
	}
}
