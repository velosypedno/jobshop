package run

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/handlers/solution"
	runservice "github.com/velosypedno/jobshop/internal/backend/services/run"
	"go.uber.org/zap"
)

type runDetailReader interface {
	GetDetail(ctx context.Context, id uuid.UUID) (runservice.RunDetail, error)
}

func NewGetHandler(svc runDetailReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		detail, err := svc.GetDetail(c.Request.Context(), id)
		if errors.Is(err, domain.ErrNotFound) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "run not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get run", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get run", nil)
			return
		}

		var solResp *solution.SolutionResponse
		if detail.Solution != nil {
			r := solution.ToResponse(*detail.Solution)
			solResp = &r
		}

		c.JSON(http.StatusOK, RunDetailResponse{
			RunResponse: ToRunResponse(detail.Run),
			Solution:    solResp,
		})
	}
}
