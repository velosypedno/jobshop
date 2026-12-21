package solver

import (
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type solverValidator interface {
	ValidateParams(family, subtype, version string, rawParams json.RawMessage) error
}

type validateSolverRequest struct {
	Family  string          `json:"family"`
	Subtype string          `json:"subtype"`
	Version string          `json:"version"`
	Params  json.RawMessage `json:"params"`
}

type validateSolverResponse struct {
	Valid bool `json:"valid"`
}

func NewValidateHandler(svc solverValidator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req validateSolverRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode validate solver request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		if err := svc.ValidateParams(req.Family, req.Subtype, req.Version, req.Params); err != nil {
			respondSolverDomainError(c, err, logger)
			return
		}

		c.JSON(http.StatusOK, validateSolverResponse{Valid: true})
	}
}
