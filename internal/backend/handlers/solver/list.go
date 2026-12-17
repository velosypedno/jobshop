package solver

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/repos"
	"go.uber.org/zap"
)

type solverLister interface {
	List(ctx context.Context) ([]repos.SolverRecord, error)
}

func NewListHandler(reg builderLookup, repo solverLister, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		records, err := repo.List(c.Request.Context())
		if err != nil {
			logger.Error("failed to list solvers", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to list solvers", nil)
			return
		}

		resp := make([]solverResponse, 0, len(records))
		for _, rec := range records {
			resp = append(resp, toSolverResponse(rec, reg))
		}

		c.JSON(http.StatusOK, resp)
	}
}
