package problem

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type problemCreator interface {
	CreateFromOrderJSON(ctx context.Context, factoryConfigID uuid.UUID, name *string, rawOrder json.RawMessage, rawConstraints json.RawMessage) (uuid.UUID, error)
	CreateFromOrderReader(ctx context.Context, factoryConfigID uuid.UUID, name *string, r io.Reader, rawConstraints json.RawMessage) (uuid.UUID, error)
}

type createProblemRequestBody struct {
	FactoryConfigID string          `json:"factory_config_id"`
	Name            *string         `json:"name"`
	Order           json.RawMessage `json:"order"`
	Constraints     json.RawMessage `json:"constraints,omitempty"`
}

type createProblemResponse struct {
	ID uuid.UUID `json:"id"`
}

func respondProblemCreateError(c *gin.Context, err error, logger *zap.Logger) {
	var valErr *domain.ValidationError
	switch {
	case errors.Is(err, domain.ErrInvalidInput):
		logger.Warn("failed to parse order json", zap.Error(err))
		handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
	case errors.Is(err, domain.ErrFactoryConfigNotFound):
		logger.Warn("factory config not found for problem creation", zap.Error(err))
		handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "factory config not found", nil)
	case errors.Is(err, domain.ErrFactoryConfigInvalid):
		var details any
		if errors.As(err, &valErr) {
			if fcErr, ok := valErr.Details.(*core.FactoryConfigError); ok {
				details = codec.ToFactoryConfigErrorDTO(fcErr)
			} else {
				details = valErr.Details
			}
		}
		logger.Warn("cannot create problem from invalid factory config", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidFactoryConfig, err.Error(), details)
	case errors.Is(err, domain.ErrInvalidOrder):
		var details any
		if errors.As(err, &valErr) {
			if ordErr, ok := valErr.Details.(*core.OrderError); ok {
				details = codec.ToOrderErrorDTO(ordErr)
			} else {
				details = valErr.Details
			}
		}
		logger.Warn("invalid order for problem creation", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidOrder, err.Error(), details)
	case errors.Is(err, domain.ErrInvalidConstraints):
		var details any
		if errors.As(err, &valErr) {
			if cErr, ok := valErr.Details.(*core.ConstraintsError); ok {
				details = codec.ToConstraintsErrorDTO(cErr)
			} else {
				details = valErr.Details
			}
		}
		logger.Warn("invalid constraints for problem creation", zap.Error(err))
		handlers.RespondError(c, http.StatusUnprocessableEntity, handlers.ErrCodeInvalidConstraints, err.Error(), details)
	default:
		logger.Error("failed to create problem", zap.Error(err))
		handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create problem", nil)
	}
}

func NewCreateHandler(svc problemCreator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req createProblemRequestBody
		if err := c.ShouldBindJSON(&req); err != nil {
			err = fmt.Errorf("create problem handler: failed to decode request body: %w", err)
			logger.Warn("failed to decode request body", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "invalid request body", nil)
			return
		}

		factoryConfigID, err := uuid.Parse(req.FactoryConfigID)
		if err != nil {
			logger.Warn("invalid factory_config_id uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid factory_config_id uuid format", nil)
			return
		}

		if len(bytes.TrimSpace(req.Order)) == 0 {
			logger.Warn("missing order field in request body")
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidRequestBody, "order field is required", nil)
			return
		}

		id, err := svc.CreateFromOrderJSON(c.Request.Context(), factoryConfigID, req.Name, req.Order, req.Constraints)
		if err != nil {
			respondProblemCreateError(c, err, logger)
			return
		}

		c.JSON(http.StatusCreated, createProblemResponse{ID: id})
	}
}
