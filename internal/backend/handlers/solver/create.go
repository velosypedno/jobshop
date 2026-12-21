package solver

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	solverservice "github.com/velosypedno/jobshop/internal/backend/services/solver"
	"go.uber.org/zap"
)

type solverCreator interface {
	Create(ctx context.Context, input solverservice.CreateInput) (uuid.UUID, error)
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

func NewCreateHandler(svc solverCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createSolverRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			logger.Warn("failed to decode create solver request", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		id, err := svc.Create(c.Request.Context(), solverservice.CreateInput{
			Name:        req.Name,
			Description: req.Description,
			Family:      req.Family,
			Subtype:     req.Subtype,
			Version:     req.Version,
			Params:      req.Params,
		})
		if err != nil {
			respondSolverDomainError(c, err, logger)
			return
		}

		c.JSON(http.StatusCreated, createSolverResponse{ID: id})
	}
}
