package solver

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type solverCreator interface {
	Create(ctx context.Context, name string, description *string, family, subtype, version string, params json.RawMessage) (uuid.UUID, error)
}

type createSolverRequest struct {
	Name        string          `json:"name"`
	Description *string         `json:"description"`
	Family      string          `json:"family"`
	Subtype     string          `json:"subtype"`
	Version     string          `json:"version"`
	Params      json.RawMessage `json:"params"`
}

type createSolverResponse struct {
	ID uuid.UUID `json:"id"`
}

func NewCreateHandler(reg builderValidator, repo solverCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createSolverRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create solver request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		name := strings.TrimSpace(req.Name)
		if name == "" {
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "name is required and must not be empty", nil)
			return
		}

		key := core.SolverMeta{
			Family:  core.SolverFamily(strings.TrimSpace(req.Family)),
			Subtype: strings.TrimSpace(req.Subtype),
			Version: strings.TrimSpace(req.Version),
		}

		if err := reg.Validate(key, req.Params); err != nil {
			respondRegistryValidationError(c, err, logger)
			return
		}

		description := normalizeOptionalDescription(req.Description)
		id, err := repo.Create(
			c.Request.Context(),
			name,
			description,
			string(key.Family),
			key.Subtype,
			key.Version,
			req.Params,
		)
		if err != nil {
			logger.Error("failed to save solver", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to save solver", nil)
			return
		}

		c.JSON(http.StatusCreated, createSolverResponse{ID: id})
	}
}
