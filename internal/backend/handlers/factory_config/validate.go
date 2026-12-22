package factoryconfig

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	fcservice "github.com/velosypedno/jobshop/internal/backend/services/factory_config"
	"go.uber.org/zap"
)

type factoryConfigValidator interface {
	ValidateFromReader(r io.Reader) (fcservice.ValidateResult, error)
}

type validateFactoryConfigResponse struct {
	IsValid         bool                         `json:"is_valid"`
	ValidationError *codec.FactoryConfigErrorDTO `json:"validation_error,omitempty"`
	ParsedConfig    json.RawMessage              `json:"parsed_config,omitempty"`
}

func NewValidateHandler(svc factoryConfigValidator, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		res, err := svc.ValidateFromReader(c.Request.Body)
		if errors.Is(err, domain.ErrInvalidInput) {
			logger.Warn("failed to parse json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}
		if err != nil {
			logger.Error("failed to validate factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to validate factory configuration", nil)
			return
		}

		c.JSON(http.StatusOK, validateFactoryConfigResponse{
			IsValid:         res.IsValid,
			ValidationError: codec.ToFactoryConfigErrorDTO(res.ValidationError),
			ParsedConfig:    res.ParsedConfig,
		})
	}
}
