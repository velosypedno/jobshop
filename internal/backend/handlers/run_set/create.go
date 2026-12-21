package runset

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	runsetservice "github.com/velosypedno/jobshop/internal/backend/services/run_set"
	"go.uber.org/zap"
)

type runSetCreator interface {
	Create(ctx context.Context, input runsetservice.CreateInput) (runsetservice.CreateResult, error)
}

type createRunSetRequest struct {
	ProblemID   string  `json:"problem_id"`
	SolverID    string  `json:"solver_id"`
	RunsCount   int     `json:"runs_count"`
	Name        *string `json:"name"`
	Description *string `json:"description"`
}

type createRunSetResponse struct {
	ID        uuid.UUID              `json:"id"`
	RunsCount int                    `json:"runs_count"`
	Status    domain.AggregateStatus `json:"status"`
}

func NewCreateHandler(svc runSetCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createRunSetRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create run set request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		problemID, err := uuid.Parse(req.ProblemID)
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid problem_id uuid format", nil)
			return
		}
		solverID, err := uuid.Parse(req.SolverID)
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid solver_id uuid format", nil)
			return
		}

		res, err := svc.Create(c.Request.Context(), runsetservice.CreateInput{
			ProblemID:   problemID,
			SolverID:    solverID,
			RunsCount:   req.RunsCount,
			Name:        req.Name,
			Description: req.Description,
		})
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrInvalidInput):
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
			case errors.Is(err, domain.ErrProblemNotFound):
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "problem not found", nil)
			case errors.Is(err, domain.ErrSolverNotFound):
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
			case errors.Is(err, domain.ErrBuilderNotFound):
				handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderNotFound, err.Error(), nil)
			default:
				logger.Error("failed to create run set", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create run set", nil)
			}
			return
		}

		c.JSON(http.StatusCreated, createRunSetResponse{
			ID:        res.ID,
			RunsCount: res.RunsCount,
			Status:    res.Status,
		})
	}
}
