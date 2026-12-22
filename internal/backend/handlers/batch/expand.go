package batch

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	batchservice "github.com/velosypedno/jobshop/internal/backend/services/batch"
	"go.uber.org/zap"
)

type batchExpander interface {
	Expand(ctx context.Context, batchID uuid.UUID, input batchservice.ExpandInput) (batchservice.ExpandResult, error)
}

type expandBatchRequest struct {
	ProblemIDs  []string `json:"problem_ids"`
	SolverIDs   []string `json:"solver_ids"`
	RunsPerPair int      `json:"runs_per_pair"`
}

type expandBatchResponse struct {
	ID                uuid.UUID              `json:"id"`
	AddedRunSetsCount int                    `json:"added_run_sets_count"`
	AddedRunsCount    int                    `json:"added_runs_count"`
	RunsPerPair       int                    `json:"runs_per_pair"`
	Status            domain.AggregateStatus `json:"status"`
}

func NewExpandHandler(svc batchExpander, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		batchID, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid batch id uuid format", nil)
			return
		}

		var req expandBatchRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode expand batch request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		problemIDs, err := dedupeUUIDs(req.ProblemIDs, "problem_ids")
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, err.Error(), nil)
			return
		}

		solverIDs, err := dedupeUUIDs(req.SolverIDs, "solver_ids")
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, err.Error(), nil)
			return
		}

		res, err := svc.Expand(c.Request.Context(), batchID, batchservice.ExpandInput{
			ProblemIDs:  problemIDs,
			SolverIDs:   solverIDs,
			RunsPerPair: req.RunsPerPair,
		})
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrInvalidInput):
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
			case errors.Is(err, domain.ErrNotFound):
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "batch not found", nil)
			case errors.Is(err, domain.ErrProblemNotFound), errors.Is(err, domain.ErrSolverNotFound):
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, err.Error(), nil)
			case errors.Is(err, domain.ErrBuilderNotFound):
				handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderNotFound, err.Error(), nil)
			default:
				logger.Error("failed to expand batch", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to expand batch", nil)
			}
			return
		}

		c.JSON(http.StatusCreated, expandBatchResponse{
			ID:                res.ID,
			AddedRunSetsCount: res.AddedRunSetsCount,
			AddedRunsCount:    res.AddedRunsCount,
			RunsPerPair:       res.RunsPerPair,
			Status:            res.Status,
		})
	}
}
