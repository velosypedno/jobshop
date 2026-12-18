package factoryconfig

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/velosypedno/jobshop/internal/backend/handlers"
	factoryconfigrepo "github.com/velosypedno/jobshop/internal/backend/repos/factory_config"
	"github.com/velosypedno/jobshop/internal/dag/parser"
	"github.com/velosypedno/jobshop/pkg/dag/core"
	"go.uber.org/zap"
)

type createFactoryConfigRepo interface {
	Create(ctx context.Context, params factoryconfigrepo.CreateParams) (uuid.UUID, error)
}

type createFactoryConfigResponse struct {
	ID              uuid.UUID                `json:"id"`
	ParentID        *uuid.UUID               `json:"parent_id"`
	IsValid         bool                     `json:"is_valid"`
	ValidationError *core.FactoryConfigError `json:"validation_error"`
}

func NewUploadHandler(repo createFactoryConfigRepo, logger *zap.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		file, _, err := c.Request.FormFile("file")
		if err != nil {
			err = fmt.Errorf("upload factory config handler: failed to get file from form: %w", err)
			logger.Warn("failed to get file from form", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeMissingFile, "failed to get file from form", nil)
			return
		}
		defer file.Close()

		var parentID *uuid.UUID
		if parentIDParam := c.PostForm("parent_id"); parentIDParam != "" {
			parsed, err := uuid.Parse(parentIDParam)
			if err != nil {
				logger.Warn("invalid parent_id uuid format", zap.Error(err))
				handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidUUID, "invalid parent_id uuid format", nil)
				return
			}
			parentID = &parsed
		}

		config, err := parser.ParseFactoryConfig(file)
		if err != nil {
			err = fmt.Errorf("upload factory config handler: failed to parse json: %w", err)
			logger.Warn("failed to parse json", zap.Error(err))
			handlers.RespondError(c, http.StatusBadRequest, handlers.ErrCodeInvalidJSON, err.Error(), nil)
			return
		}

		isValid, cfgErr, err := validateFactoryConfig(config)
		if err != nil {
			logger.Error("failed to initialize manufactory", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to validate factory configuration", nil)
			return
		}

		var name *string
		if nameParam := c.PostForm("name"); nameParam != "" {
			name = &nameParam
		}

		id, err := repo.Create(c.Request.Context(), factoryconfigrepo.CreateParams{
			Name:            name,
			ParentID:        parentID,
			Config:          config,
			IsValid:         isValid,
			ValidationError: cfgErr,
		})
		if errors.Is(err, factoryconfigrepo.ErrParentNotFound) {
			logger.Warn("parent factory config not found", zap.Any("parent_id", parentID))
			handlers.RespondError(c, http.StatusNotFound, handlers.ErrCodeNotFound, "parent factory config not found", nil)
			return
		}
		if err != nil {
			logger.Error("failed to create factory config", zap.Error(err))
			handlers.RespondError(c, http.StatusInternalServerError, handlers.ErrCodeInternalError, "failed to create factory config", nil)
			return
		}

		c.JSON(http.StatusCreated, createFactoryConfigResponse{
			ID:              id,
			ParentID:        parentID,
			IsValid:         isValid,
			ValidationError: cfgErr,
		})
	}
}
