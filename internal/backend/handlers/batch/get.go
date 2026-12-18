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
	"go.uber.org/zap"
)

type batchReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (repos.BatchRecord, error)
}

type batchRunsLister interface {
	List(ctx context.Context, filter repos.RunFilter) ([]repos.RunRecord, int, error)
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

		runRecords, _, err := runRepo.List(ctx, repos.RunFilter{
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
