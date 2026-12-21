package batch

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	runsethandlers "github.com/velosypedno/jobshop/internal/backend/handlers/run_set"
	"go.uber.org/zap"
)

type batchReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.BatchSummary, error)
}

type batchRunSetsLister interface {
	List(ctx context.Context, filter domain.RunSetFilter) ([]domain.RunSetSummary, int, error)
}

func NewGetHandler(batchRepo batchReader, runSetRepo batchRunSetsLister, logger *zap.Logger) gin.HandlerFunc {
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

		runSetRecords, _, err := runSetRepo.List(ctx, domain.RunSetFilter{
			BatchID: &id,
			Limit:   domain.MaxListLimit,
			Offset:  0,
		})
		if err != nil {
			logger.Error("failed to list batch run sets", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list batch run sets", nil)
			return
		}

		runSets := make([]runsethandlers.RunSetResponse, 0, len(runSetRecords))
		for _, rs := range runSetRecords {
			runSets = append(runSets, runsethandlers.ToRunSetResponse(rs))
		}

		c.JSON(http.StatusOK, BatchDetailResponse{
			BatchResponse: toBatchResponse(rec),
			RunSets:       runSets,
		})
	}
}
