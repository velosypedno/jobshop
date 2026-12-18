package solution

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solutionrepo "github.com/velosypedno/jobshop/internal/backend/repos/solution"
	"go.uber.org/zap"
)

type solutionReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (solutionrepo.Record, error)
}

type SolutionResponse struct {
	ID         uuid.UUID               `json:"id"`
	RunID      uuid.UUID               `json:"run_id"`
	CreatedAt  string                  `json:"created_at"`
	Objectives solutionrepo.Objectives `json:"objectives"`
	Schedule   json.RawMessage         `json:"schedule"`
}

func ToResponse(rec solutionrepo.Record) SolutionResponse {
	return SolutionResponse{
		ID:         rec.ID,
		RunID:      rec.RunID,
		CreatedAt:  rec.CreatedAt.Format(time.RFC3339),
		Objectives: rec.Objectives,
		Schedule:   rec.Schedule,
	}
}

func NewGetHandler(repo solutionReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solution uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		rec, err := repo.GetByID(c.Request.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "solution not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to get solution", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get solution", nil)
			return
		}

		c.JSON(http.StatusOK, ToResponse(rec))
	}
}
