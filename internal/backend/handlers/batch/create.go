package batch

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	batchservice "github.com/velosypedno/jobshop/internal/backend/services/batch"
	"go.uber.org/zap"
)

type batchCreator interface {
	Create(ctx context.Context, input batchservice.CreateInput) (batchservice.CreateResult, error)
}

type createBatchRequest struct {
	Name        string   `json:"name"`
	Description *string  `json:"description"`
	ProblemIDs  []string `json:"problem_ids"`
	SolverIDs   []string `json:"solver_ids"`
	RunsPerPair int      `json:"runs_per_pair"`
}

type createBatchResponse struct {
	ID           uuid.UUID              `json:"id"`
	RunSetsCount int                    `json:"run_sets_count"`
	RunsCount    int                    `json:"runs_count"`
	Status       domain.AggregateStatus `json:"status"`
}

func dedupeUUIDs(raw []string, field string) ([]uuid.UUID, error) {
	seen := make(map[uuid.UUID]struct{}, len(raw))
	out := make([]uuid.UUID, 0, len(raw))
	for _, s := range raw {
		id, err := uuid.Parse(strings.TrimSpace(s))
		if err != nil {
			return nil, fmt.Errorf("invalid uuid %q in %s", s, field)
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out, nil
}

func NewCreateHandler(svc batchCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createBatchRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create batch request", zap.Error(err))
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

		res, err := svc.Create(c.Request.Context(), batchservice.CreateInput{
			Name:        req.Name,
			Description: req.Description,
			ProblemIDs:  problemIDs,
			SolverIDs:   solverIDs,
			RunsPerPair: req.RunsPerPair,
		})
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrInvalidInput):
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
			case errors.Is(err, domain.ErrProblemNotFound), errors.Is(err, domain.ErrSolverNotFound):
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, err.Error(), nil)
			case errors.Is(err, domain.ErrBuilderNotFound):
				handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderNotFound, err.Error(), nil)
			default:
				logger.Error("failed to create batch", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create batch", nil)
			}
			return
		}

		c.JSON(http.StatusCreated, createBatchResponse{
			ID:           res.ID,
			RunSetsCount: res.RunSetsCount,
			RunsCount:    res.RunsCount,
			Status:       res.Status,
		})
	}
}
