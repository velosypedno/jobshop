package batch

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strings"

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

type batchCreator interface {
	Create(ctx context.Context, name string, description *string) (uuid.UUID, error)
}

type batchRunSetsCreator interface {
	CreateMany(ctx context.Context, specs []domain.CreateRunSetSpec) ([]uuid.UUID, error)
}

type batchRunsCreator interface {
	CreateMany(ctx context.Context, specs []domain.CreateRunSpec) ([]uuid.UUID, error)
}

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type runDispatcher interface {
	Submit(task runner.Task)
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

const maxRunsPerBatch = 1000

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

func NewCreateHandler(
	problemRepo problemReader,
	solverRepo solverReader,
	batchRepo batchCreator,
	runSetRepo batchRunSetsCreator,
	runRepo batchRunsCreator,
	reg builderLookup,
	dispatcher runDispatcher,
	logger *zap.Logger,
) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createBatchRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create batch request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		name := strings.TrimSpace(req.Name)
		if name == "" {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "name is required and must not be empty", nil)
			return
		}

		problemIDs, err := dedupeUUIDs(req.ProblemIDs, "problem_ids")
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, err.Error(), nil)
			return
		}
		if len(problemIDs) == 0 {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "problem_ids must contain at least one problem", nil)
			return
		}

		solverIDs, err := dedupeUUIDs(req.SolverIDs, "solver_ids")
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, err.Error(), nil)
			return
		}
		if len(solverIDs) == 0 {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "solver_ids must contain at least one solver", nil)
			return
		}

		runsPerPair := req.RunsPerPair
		if runsPerPair <= 0 {
			runsPerPair = 1
		}

		totalRuns := len(problemIDs) * len(solverIDs) * runsPerPair
		if totalRuns > maxRunsPerBatch {
			handlers.RespondError(
				c,
				http.StatusBadRequest,
				handlers.ErrCodeInvalidRequestBody,
				fmt.Sprintf("batch would create %d runs, exceeding maximum limit of %d", totalRuns, maxRunsPerBatch),
				nil,
			)
			return
		}

		ctx := c.Request.Context()

		problemsByID := make(map[uuid.UUID]*core.Problem, len(problemIDs))
		for _, pid := range problemIDs {
			probRec, err := problemRepo.GetByID(ctx, pid)
			if err != nil {
				if errors.Is(err, sql.ErrNoRows) {
					handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, fmt.Sprintf("problem %s not found", pid), nil)
					return
				}
				logger.Error("failed to verify problem for batch", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to verify problems", nil)
				return
			}
			p := probRec.Problem
			problemsByID[pid] = &p
		}

		solversByID := make(map[uuid.UUID]runner.SolverSpec, len(solverIDs))
		for _, sid := range solverIDs {
			solverRec, err := solverRepo.GetByID(ctx, sid)
			if err != nil {
				if errors.Is(err, sql.ErrNoRows) {
					handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, fmt.Sprintf("solver %s not found", sid), nil)
					return
				}
				logger.Error("failed to verify solver for batch", zap.Error(err))
				handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to verify solvers", nil)
				return
			}
			key := solverRec.Meta()
			if _, ok := reg.Get(key); !ok {
				handlers.RespondError(
					c,
					http.StatusUnprocessableEntity,
					handlers.ErrCodeBuilderNotFound,
					fmt.Sprintf("builder %s for solver %s is no longer registered", key, solverRec.Name),
					nil,
				)
				return
			}
			solversByID[sid] = runner.SolverSpec{
				Meta:   key,
				Name:   solverRec.Name,
				Params: solverRec.Params,
			}
		}

		desc := normalizeOptionalDescription(req.Description)
		batchID, err := batchRepo.Create(ctx, name, desc)
		if err != nil {
			logger.Error("failed to create batch", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create batch", nil)
			return
		}

		runSetSpecs := make([]domain.CreateRunSetSpec, 0, len(problemIDs)*len(solverIDs))
		for _, pid := range problemIDs {
			for _, sid := range solverIDs {
				bid := batchID
				runSetSpecs = append(runSetSpecs, domain.CreateRunSetSpec{
					BatchID:     &bid,
					ProblemID:   pid,
					SolverID:    sid,
					PlannedRuns: runsPerPair,
				})
			}
		}

		runSetIDs, err := runSetRepo.CreateMany(ctx, runSetSpecs)
		if err != nil {
			logger.Error("failed to create batch run sets", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create batch run sets", nil)
			return
		}

		type pendingTaskMeta struct {
			problemID uuid.UUID
			solverID  uuid.UUID
		}
		runSpecs := make([]domain.CreateRunSpec, 0, totalRuns)
		taskMetas := make([]pendingTaskMeta, 0, totalRuns)
		for i, rsID := range runSetIDs {
			rsSpec := runSetSpecs[i]
			for k := 1; k <= runsPerPair; k++ {
				runSpecs = append(runSpecs, domain.CreateRunSpec{
					RunSetID: rsID,
					RunIndex: k,
				})
				taskMetas = append(taskMetas, pendingTaskMeta{
					problemID: rsSpec.ProblemID,
					solverID:  rsSpec.SolverID,
				})
			}
		}

		runIDs, err := runRepo.CreateMany(ctx, runSpecs)
		if err != nil {
			logger.Error("failed to create batch runs", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create batch runs", nil)
			return
		}

		for i, rid := range runIDs {
			meta := taskMetas[i]
			dispatcher.Submit(runner.Task{
				ID:      rid,
				Problem: problemsByID[meta.problemID],
				Solver:  solversByID[meta.solverID],
			})
		}

		c.JSON(http.StatusCreated, createBatchResponse{
			ID:           batchID,
			RunSetsCount: len(runSetIDs),
			RunsCount:    len(runIDs),
			Status:       domain.AggregateStatusPending,
		})
	}
}
