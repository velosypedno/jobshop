package solver

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"go.uber.org/zap"
)

type solverResponse struct {
	ID           uuid.UUID       `json:"id"`
	CreatedAt    time.Time       `json:"created_at"`
	Name         string          `json:"name"`
	Description  *string         `json:"description,omitempty"`
	Family       string          `json:"family"`
	Subtype      string          `json:"subtype"`
	Version      string          `json:"version"`
	Params       json.RawMessage `json:"params"`
	IsAvailable  bool            `json:"is_available"`
	IsDeprecated bool            `json:"is_deprecated"`
}

func toSolverResponse(rec solverservice.EnrichedSolver) solverResponse {
	return solverResponse{
		ID:           rec.ID,
		CreatedAt:    rec.CreatedAt,
		Name:         rec.Name,
		Description:  rec.Description,
		Family:       rec.Family,
		Subtype:      rec.Subtype,
		Version:      rec.Version,
		Params:       rec.Params,
		IsAvailable:  rec.IsAvailable,
		IsDeprecated: rec.IsDeprecated,
	}
}

func respondSolverDomainError(c *gin.Context, err error, logger *zap.Logger) {
	var valErr *domain.ValidationError
	switch {
	case errors.Is(err, domain.ErrInvalidInput):
		handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, err.Error(), nil)
	case errors.Is(err, domain.ErrBuilderNotFound):
		logger.Warn("solver builder not found", zap.Error(err))
		handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeBuilderNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrBuilderDeprecated):
		logger.Warn("solver builder is deprecated", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderDeprecated, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidSolverParams):
		var details any
		if errors.As(err, &valErr) {
			details = valErr.Details
		}
		logger.Warn("invalid solver parameters", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidSolverParams, err.Error(), details)
	default:
		logger.Error("unexpected solver error", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to process solver request", nil)
	}
}
