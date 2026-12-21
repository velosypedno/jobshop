package solver

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type validateSolverRequest struct {
	Family  string          `json:"family"`
	Subtype string          `json:"subtype"`
	Version string          `json:"version"`
	Params  json.RawMessage `json:"params"`
}

type validateSolverResponse struct {
	Valid bool `json:"valid"`
}

func NewValidateHandler(reg builderValidator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req validateSolverRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode validate solver request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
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

		c.JSON(http.StatusOK, validateSolverResponse{Valid: true})
	}
}
