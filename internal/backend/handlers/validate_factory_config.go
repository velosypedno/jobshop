package handlers

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/velosypedno/jobshop/internal/dag/parser"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type validateFactoryConfigResponse struct {
	IsValid         bool                     `json:"is_valid"`
	ValidationError *core.FactoryConfigError `json:"validation_error,omitempty"`
}

func validateFactoryConfig(config core.FactoryConfig) (bool, *core.FactoryConfigError, error) {
	if _, err := core.NewManufactory(config); err != nil {
		var cfgErr *core.FactoryConfigError
		if errors.As(err, &cfgErr) {
			return false, cfgErr, nil
		}
		return false, nil, err
	}
	return true, nil, nil
}

func NewValidateFactoryConfigHandler(logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		config, err := parser.ParseFactoryConfig(c.Request.Body)
		if err != nil {
			err = fmt.Errorf("validate factory config handler: failed to parse json: %w", err)
			logger.Warn("failed to parse json", zap.Error(err))
			respondError(c, http.StatusBadRequest, ErrCodeInvalidJSON, err.Error(), nil)
			return
		}

		isValid, cfgErr, err := validateFactoryConfig(config)
		if err != nil {
			logger.Error("failed to initialize manufactory", zap.Error(err))
			respondError(c, http.StatusInternalServerError, ErrCodeInternalError, "failed to validate factory configuration", nil)
			return
		}

		c.JSON(http.StatusOK, validateFactoryConfigResponse{
			IsValid:         isValid,
			ValidationError: cfgErr,
		})
	}
}
