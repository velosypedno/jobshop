package runset

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	"github.com/velosypedno/jobshop/internal/backend/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type problemReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Problem, error)
}

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.Solver, error)
}

type runSetCreator interface {
	Create(ctx context.Context, spec domain.CreateRunSetSpec) (uuid.UUID, error)
}

type runsCreator interface {
	CreateMany(ctx context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type runDispatcher interface {
	Submit(task runner.Task)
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

const maxRunsPerSet = 1000

func NewCreateHandler(
	problemRepo problemReader,
	solverRepo solverReader,
	runSetRepo runSetCreator,
	runRepo runsCreator,
	reg builderLookup,
	dispatcher runDispatcher,
	logger *zap.Logger,
) gin.HandlerFunc {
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

		runsCount := req.RunsCount
		if runsCount <= 0 {
			runsCount = 1
		}
		if runsCount > maxRunsPerSet {
			handlers.RespondError(
				c,
				http.StatusBadRequest,
				handlers.ErrCodeInvalidRequestBody,
				fmt.Sprintf("runs_count %d exceeds maximum limit of %d", runsCount, maxRunsPerSet),
				nil,
			)
			return
		}

		ctx := c.Request.Context()

		probRec, err := problemRepo.GetByID(ctx, problemID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "problem not found", nil)
				return
			}
			logger.Error("failed to verify problem for run set", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load problem", nil)
			return
		}

		solverRec, err := solverRepo.GetByID(ctx, solverID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
				return
			}
			logger.Error("failed to verify solver for run set", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load solver", nil)
			return
		}

		key := solverRec.Meta()
		if _, ok := reg.Get(key); !ok {
			handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderNotFound, "solver builder is no longer registered", nil)
			return
		}

		runSetID, err := runSetRepo.Create(ctx, domain.CreateRunSetSpec{
			ProblemID:   problemID,
			SolverID:    solverID,
			Name:        normalizeOptionalText(req.Name),
			Description: normalizeOptionalText(req.Description),
			PlannedRuns: runsCount,
		})
		if err != nil {
			logger.Error("failed to create run set", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create run set", nil)
			return
		}

		specs := make([]domain.CreateRunSpec, 0, runsCount)
		for k := 1; k <= runsCount; k++ {
			specs = append(specs, domain.CreateRunSpec{
				RunSetID: runSetID,
				RunIndex: k,
			})
		}

		runIDs, err := runRepo.CreateMany(ctx, specs)
		if err != nil {
			logger.Error("failed to create runs for run set", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create runs", nil)
			return
		}

		p := probRec.Problem
		solverSpec := runner.SolverSpec{
			Meta:   key,
			Name:   solverRec.Name,
			Params: solverRec.Params,
		}
		for _, rid := range runIDs {
			dispatcher.Submit(runner.Task{
				ID:      rid,
				Problem: &p,
				Solver:  solverSpec,
			})
		}

		c.JSON(http.StatusCreated, createRunSetResponse{
			ID:        runSetID,
			RunsCount: len(runIDs),
			Status:    domain.AggregateStatusPending,
		})
	}
}
