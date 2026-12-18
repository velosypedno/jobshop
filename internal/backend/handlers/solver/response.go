package solver

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/internal/backend/registry"
	"github.com/velosypedno/jobshop/internal/backend/registry/builders"
	solverrepo "github.com/velosypedno/jobshop/internal/backend/repos/solver"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type builderLookup interface {
	Get(key core.SolverMeta) (builders.Builder, bool)
}

type builderValidator interface {
	Validate(key core.SolverMeta, rawParams json.RawMessage) error
}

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

func toSolverResponse(rec solverrepo.Record, reg builderLookup) solverResponse {
	params := rec.Params
	if len(bytes.TrimSpace(params)) == 0 {
		params = json.RawMessage(`{}`)
	}

	var isAvailable, isDeprecated bool
	if reg != nil {
		if b, ok := reg.Get(core.SolverMeta{
			Family:  core.SolverFamily(rec.Family),
			Subtype: rec.Subtype,
			Version: rec.Version,
		}); ok {
			isAvailable = true
			isDeprecated = b.Info().Deprecated
		}
	}

	return solverResponse{
		ID:           rec.ID,
		CreatedAt:    rec.CreatedAt,
		Name:         rec.Name,
		Description:  rec.Description,
		Family:       rec.Family,
		Subtype:      rec.Subtype,
		Version:      rec.Version,
		Params:       params,
		IsAvailable:  isAvailable,
		IsDeprecated: isDeprecated,
	}
}

func normalizeOptionalDescription(desc *string) *string {
	if desc == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*desc)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func respondRegistryValidationError(c *gin.Context, err error, logger *zap.Logger) {
	if errors.Is(err, registry.ErrBuilderNotFound) {
		logger.Warn("solver builder not found", zap.Error(err))
		handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeBuilderNotFound, err.Error(), nil)
		return
	}
	if errors.Is(err, registry.ErrBuilderDeprecated) {
		logger.Warn("solver builder is deprecated", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeBuilderDeprecated, err.Error(), nil)
		return
	}
	var paramsErr *builders.SolverParamsError
	if errors.As(err, &paramsErr) {
		logger.Warn("invalid solver parameters", zap.Error(paramsErr))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidSolverParams, paramsErr.Error(), paramsErr)
		return
	}
	logger.Error("unexpected solver validation error", zap.Error(err))
	handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to validate solver parameters", nil)
}
