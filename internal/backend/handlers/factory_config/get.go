package factoryconfig

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	factoryconfigrepo "github.com/velosypedno/jobshop/internal/backend/repos/factory_config"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type getFactoryConfigRepo interface {
	GetByID(ctx context.Context, id uuid.UUID) (factoryconfigrepo.Record, error)
}

type getFactoryConfigResponse struct {
	ID              uuid.UUID                `json:"id"`
	ParentID        *uuid.UUID               `json:"parent_id"`
	CreatedAt       string                   `json:"created_at"`
	Version         string                   `json:"version"`
	Name            *string                  `json:"name"`
	IsValid         bool                     `json:"is_valid"`
	ValidationError *core.FactoryConfigError `json:"validation_error"`
	Config          json.RawMessage          `json:"config"`
}

func NewGetHandler(repo getFactoryConfigRepo, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		idParam := c.Param("id")
		id, err := uuid.Parse(idParam)
		if err != nil {
			err = fmt.Errorf("get factory config handler: invalid uuid format: %w", err)
			logger.Warn("invalid uuid format", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid uuid format", nil)
			return
		}

		record, err := repo.GetByID(c.Request.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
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

		configJSON, err := record.Config.ToJSON()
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
			ValidationError: record.ValidationError,
			Config:          configJSON,
		}

		c.JSON(http.StatusOK, response)
	}
}
