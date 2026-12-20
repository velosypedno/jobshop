package run

import (
	"context"
	"database/sql"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	problemrepo "github.com/velosypedno/jobshop/internal/backend/repos/problem"
	runrepo "github.com/velosypedno/jobshop/internal/backend/repos/run"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"github.com/velosypedno/jobshop/internal/backend/runner"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type problemReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (problemrepo.Record, error)
}

type solverReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (solverrepo.Record, error)
}

type runCreator interface {
	Create(ctx context.Context, spec runrepo.CreateSpec) (uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type runDispatcher interface {
	Submit(task runner.Task)
}

type createRunRequest struct {
	ProblemID string `json:"problem_id"`
	SolverID  string `json:"solver_id"`
}

func NewCreateHandler(
	problemRepo problemReader,
	solverRepo solverReader,
	runRepo runCreator,
	reg builderLookup,
	dispatcher runDispatcher,
	logger *zap.Logger,
) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createRunRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create run request", zap.Error(err))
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

		ctx := c.Request.Context()

		probRec, err := problemRepo.GetByID(ctx, problemID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "problem not found", nil)
				return
			}
			logger.Error("failed to verify problem for run", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load problem", nil)
			return
		}

		solverRec, err := solverRepo.GetByID(ctx, solverID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solver not found", nil)
				return
			}
			logger.Error("failed to verify solver for run", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to load solver", nil)
			return
		}

		key := core.SolverMeta{
			Family:  core.SolverFamily(solverRec.Family),
			Subtype: solverRec.Subtype,
			Version: solverRec.Version,
		}
		if _, ok := reg.Get(key); !ok {
			handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderNotFound, "solver builder is no longer registered", nil)
			return
		}

		runID, err := runRepo.Create(ctx, runrepo.CreateSpec{
			ProblemID: problemID,
			SolverID:  solverID,
		})
		if err != nil {
			logger.Error("failed to create run", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create run", nil)
			return
		}

		p := probRec.Problem
		dispatcher.Submit(runner.Task{
			ID:      runID,
			Problem: &p,
			Solver: runner.SolverSpec{
				Meta:   key,
				Name:   solverRec.Name,
				Params: solverRec.Params,
			},
		})

		c.JSON(http.StatusCreated, gin.H{
			"id":     runID,
			"status": runrepo.StatusPending,
		})
	}
}
