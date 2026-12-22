package factoryconfig

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/codec"
	"github.com/velosypedno/jobshop/internal/backend/domain"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	"go.uber.org/zap"
)

type factoryConfigReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.FactoryConfig, error)
}

type getFactoryConfigResponse struct {
	ID              uuid.UUID                    `json:"id"`
	ParentID        *uuid.UUID                   `json:"parent_id"`
	CreatedAt       string                       `json:"created_at"`
	Version         string                       `json:"version"`
	Name            *string                      `json:"name"`
	IsValid         bool                         `json:"is_valid"`
	ValidationError *codec.FactoryConfigErrorDTO `json:"validation_error"`
	Config          json.RawMessage              `json:"config"`
}

func NewGetHandler(svc factoryConfigReader, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("get factory config handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		record, err := svc.GetByID(c.Request.Context(), id)
		if errors.Is(err, domain.ErrNotFound) {
			logger.Warn("factory config not found", zap.String("id", idParam))
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "factory config not found", nil)
			return
		}
		if err != nil {
			err = fmt.Errorf("get factory config handler: failed to get by id: %w", err)
			logger.Error("failed to get factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to get factory config", nil)
			return
		}

		configJSON, err := codec.EncodeFactoryConfig(record.Config)
		if err != nil {
			err = fmt.Errorf("get factory config handler: failed to marshal config: %w", err)
			logger.Error("failed to marshal config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to marshal config", nil)
			return
		}

		response := getFactoryConfigResponse{
			ID:              record.ID,
			ParentID:        record.ParentID,
			CreatedAt:       record.CreatedAt.Format(time.RFC3339),
			Version:         record.Version,
			Name:            record.Name,
			IsValid:         record.IsValid,
			ValidationError: codec.ToFactoryConfigErrorDTO(record.ValidationError),
			Config:          configJSON,
		}

		c.JSON(http.StatusOK, response)
	}
}
