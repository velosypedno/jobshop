package solution

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type solutionReader interface {
	GetSolution(ctx context.Context, id uuid.UUID) (domain.Solution, error)
}

type SolutionObjectivesResponse struct {
	MakespanSeconds float64 `json:"makespan_seconds"`
	MakespanDisplay string  `json:"makespan_display"`
	Utilization     float64 `json:"utilization"`
}

type SolutionResponse struct {
	ID         uuid.UUID                  `json:"id"`
	RunID      uuid.UUID                  `json:"run_id"`
	CreatedAt  string                     `json:"created_at"`
	Objectives SolutionObjectivesResponse `json:"objectives"`
	Schedule   json.RawMessage            `json:"schedule"`
	Telemetry  any                        `json:"telemetry,omitempty"`
}

func ToResponse(rec domain.Solution) SolutionResponse {
	return SolutionResponse{
		ID:        rec.ID,
		RunID:     rec.RunID,
		CreatedAt: rec.CreatedAt.Format(time.RFC3339),
		Objectives: SolutionObjectivesResponse{
			MakespanSeconds: rec.Objectives.MakespanSeconds,
			MakespanDisplay: FormatSecondsDisplay(rec.Objectives.MakespanSeconds),
			Utilization:     rec.Objectives.Utilization,
		},
		Schedule:  rec.Schedule,
		Telemetry: toTelemetryResponse(rec.Telemetry),
	}
}

func FormatSecondsDisplay(seconds float64) string {
	totalSec := int64(math.Round(seconds))
	if totalSec <= 0 {
		return "0s"
	}
	h := totalSec / 3600
	m := (totalSec % 3600) / 60
	s := totalSec % 60

	if h > 0 {
		if s > 0 {
			return fmt.Sprintf("%dh %dm %ds", h, m, s)
		}
		if m > 0 {
			return fmt.Sprintf("%dh %dm", h, m)
		}
		return fmt.Sprintf("%dh", h)
	}
	if m > 0 {
		if s > 0 {
			return fmt.Sprintf("%dm %ds", m, s)
		}
		return fmt.Sprintf("%dm", m)
	}
	return fmt.Sprintf("%ds", s)
}

func NewGetHandler(svc solutionReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, err := uuid.Parse(c.Param("id"))
		if err != nil {
			logger.Warn("invalid solution uuid", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		rec, err := svc.GetSolution(c.Request.Context(), id)
		if errors.Is(err, domain.ErrNotFound) {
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
